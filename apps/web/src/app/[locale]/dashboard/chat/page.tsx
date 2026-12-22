'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { api, UserContext } from '../../../../lib/api';
import {
  Send,
  Paperclip,
  MessageSquare,
  Users,
  User,
  ArrowLeft,
  Loader2,
  FileText,
  X,
  Compass
} from 'lucide-react';

interface FileMetadata {
  name?: string;
  size?: number;
  mimeType?: string;
}

interface Message {
  id: string;
  content: string;
  type: 'TEXT' | 'DOCUMENT' | 'PHOTO' | 'VIDEO';
  fileUrl: string | null;
  fileMetadata: FileMetadata | null;
  isSystem: boolean;
  createdAt: string;
  sender: {
    id: string;
    email: string;
    role: string;
    name: string;
    avatarUrl: string | null;
  };
}

interface ChatGroup {
  id: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  classId: string | null;
  gradeId: string | null;
  avatarUrl: string | null;
  unreadCount: number;
  lastMessage: {
    id: string;
    content: string;
    type: string;
    createdAt: string;
    sender: {
      id: string;
      name: string;
    };
  } | null;
  otherUser: {
    id: string;
    email: string;
    role: string;
  } | null;
}

export default function ChatPage() {
  const searchParams = useSearchParams();
  const targetUserId = searchParams.get('userId');

  const [currentUser, setCurrentUser] = useState<UserContext | null>(null);
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Message Form State
  const [inputText, setInputText] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentType, setAttachmentType] = useState<'TEXT' | 'DOCUMENT' | 'PHOTO' | 'VIDEO'>('TEXT');
  const [uploading, setUploading] = useState(false);

  // Sockets
  const [, setSocket] = useState<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load user profile & groups
  useEffect(() => {
    async function init() {
      setLoading(true);
      const profileRes = await api.get<UserContext>('/profiles/me');
      if (profileRes.success && profileRes.data) {
        setCurrentUser(profileRes.data);
        await loadGroups(profileRes.data.role, targetUserId);
      } else {
        window.location.href = '/login';
      }
      setLoading(false);
    }
    init();
  }, [targetUserId]);

  // Handle Socket.io connection
  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    if (!token) return;

    const apiHost = process.env.NEXT_PUBLIC_API_URL 
      ? new URL(process.env.NEXT_PUBLIC_API_URL).origin 
      : 'http://localhost:4000';

    const newSocket = io(apiHost, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    newSocket.on('connect', () => {
      console.log('🚀 Sockets connected successfully.');
    });

    newSocket.on('message', (msg: Message & { chatGroupId: string }) => {
      // Append message to current thread if it belongs to selected group
      setSelectedGroup(current => {
        if (current && current.id === msg.chatGroupId) {
          setMessages(prev => {
            if (prev.some(m => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          // Automatically mark as read
          api.post(`/chat/groups/${current.id}/read`, {});
        }
        return current;
      });

      // Update last message in group list
      setGroups(prev => 
        prev.map(g => {
          if (g.id === msg.chatGroupId) {
            return {
              ...g,
              lastMessage: {
                id: msg.id,
                content: msg.content || (msg.type !== 'TEXT' ? `Shared a ${msg.type.toLowerCase()}` : ''),
                type: msg.type,
                createdAt: msg.createdAt,
                sender: {
                  id: msg.sender.id,
                  name: msg.sender.name
                }
              },
              unreadCount: selectedGroup && selectedGroup.id === msg.chatGroupId ? 0 : g.unreadCount + (msg.sender.id !== currentUser?.id ? 1 : 0)
            };
          }
          return g;
        })
      );
    });

    newSocket.on('unread-update', (data: { chatGroupId: string; unreadCount: number }) => {
      setGroups(prev => 
        prev.map(g => g.id === data.chatGroupId ? { ...g, unreadCount: data.unreadCount } : g)
      );
    });

    newSocket.on('group-created', () => {
      if (currentUser) {
        loadGroups(currentUser.role);
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [selectedGroup, currentUser]);

  // Scroll message thread to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function loadGroups(role: string, targetId?: string | null) {
    const res = await api.get<ChatGroup[]>('/chat/groups');
    if (res.success && res.data) {
      setGroups(res.data);

      // If user queried a targetUserId from staff directory, check if conversation exists or trigger creation
      if (targetId) {
        const found = res.data.find(g => g.isPrivate && g.otherUser?.id === targetId);
        if (found) {
          handleSelectGroup(found);
        } else {
          // Initialize direct message
          setMessagesLoading(true);
          const directRes = await api.post<{ id: string }>('/chat/groups/direct', { targetUserId: targetId });
          if (directRes.success && directRes.data) {
            // Reload threads and select the new group
            const reloadRes = await api.get<ChatGroup[]>('/chat/groups');
            if (reloadRes.success && reloadRes.data) {
              setGroups(reloadRes.data);
              const newlyCreated = reloadRes.data.find(g => g.id === directRes.data?.id);
              if (newlyCreated) handleSelectGroup(newlyCreated);
            }
          }
          setMessagesLoading(false);
        }
      }
    }
  }

  const handleSelectGroup = async (group: ChatGroup) => {
    setSelectedGroup(group);
    setMessagesLoading(true);
    setErrorMsg(null);
    setMessages([]);

    const res = await api.get<Message[]>(`/chat/groups/${group.id}/messages`);
    setMessagesLoading(false);

    if (res.success && res.data) {
      setMessages(res.data);
      // Mark as read
      await api.post(`/chat/groups/${group.id}/read`, {});
      // Reset unread count locally
      setGroups(prev => prev.map(g => g.id === group.id ? { ...g, unreadCount: 0 } : g));
    } else {
      setErrorMsg(res.error?.message || 'Failed to fetch message history.');
    }
  };

  // Uppy Direct Upload mock helper
  const uploadAttachment = async (file: File): Promise<string> => {
    // 1. Get presigned upload parameters
    const res = await api.get<{ uploadUrl: string; fileUrl: string; isMock?: boolean }>(`/chat/presigned-url?filename=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(file.type)}`);
    if (!res.success || !res.data) {
      throw new Error(res.error?.message || 'Failed to sign attachment upload');
    }
    const { uploadUrl, fileUrl, isMock } = res.data;

    if (isMock) {
      // Mock File Upload (multipart POST to local directory)
      const token = localStorage.getItem('accessToken');
      const formData = new FormData();
      formData.append('file', file);

      const mockRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });

      const mockData = await mockRes.json();
      if (!mockData.success) {
        throw new Error('Local file upload failed.');
      }
      return mockData.data.fileUrl;
    } else {
      // Production Direct DO Spaces Upload
      const s3Res = await fetch(uploadUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': file.type
        },
        body: file
      });
      if (!s3Res.ok) {
        throw new Error('Spaces storage upload rejected.');
      }
      return fileUrl;
    }
  };

  const determineFileType = (file: File): 'DOCUMENT' | 'PHOTO' | 'VIDEO' => {
    const mime = file.type;
    if (mime.startsWith('image/')) return 'PHOTO';
    if (mime.startsWith('video/')) return 'VIDEO';
    return 'DOCUMENT';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setAttachment(file);
      setAttachmentType(determineFileType(file));
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup) return;
    if (!inputText.trim() && !attachment) return;

    setUploading(true);
    let fileUrl: string | null = null;
    let fileMetadata: FileMetadata | null = null;

    try {
      if (attachment) {
        fileUrl = await uploadAttachment(attachment);
        fileMetadata = {
          name: attachment.name,
          size: attachment.size,
          mimeType: attachment.type
        };
      }

      const payload = {
        content: inputText.trim(),
        type: attachment ? attachmentType : 'TEXT',
        fileUrl,
        fileMetadata
      };

      const res = await api.post<Message>(`/chat/groups/${selectedGroup.id}/messages`, payload);
      if (res.success && res.data) {
        setInputText('');
        setAttachment(null);
        setAttachmentType('TEXT');
      } else {
        setErrorMsg(res.error?.message || 'Failed to dispatch message.');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Attachment upload failed.';
      setErrorMsg(message);
    } finally {
      setUploading(false);
    }
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  };

  return (
    <main className="relative flex h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Glow Effects */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-purple-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* Main Container Split Layout */}
      <div className="relative z-10 flex w-full h-full max-w-[1400px] mx-auto p-4 md:p-6 gap-6">
        
        {/* LEFT COLUMN: Sidebar threads */}
        <div className="flex flex-col w-full md:w-[360px] shrink-0 bg-slate-900/40 border border-slate-800/80 rounded-3xl overflow-hidden backdrop-blur-xl shadow-2xl">
          <div className="p-5 border-b border-slate-800/60 bg-slate-950/20 flex flex-col gap-3">
            <a href="/dashboard" className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 transition w-fit">
              <ArrowLeft className="w-3 h-3" /> Dashboard
            </a>
            <h1 className="text-xl font-bold bg-gradient-to-r from-indigo-400 to-purple-400 bg-clip-text text-transparent">
              Admissions Chat
            </h1>
            <p className="text-xxs text-slate-500">Real-time messaging channels</p>
          </div>

          {/* Conversations Directory */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1">
            {groups.length === 0 ? (
              <div className="p-8 text-center text-slate-600 text-xs">
                <Compass className="w-8 h-8 mx-auto mb-2 text-slate-800 animate-spin" />
                No active chat channels found.
              </div>
            ) : (
              groups.map((group) => {
                const isSelected = selectedGroup?.id === group.id;
                return (
                  <button
                    key={group.id}
                    onClick={() => handleSelectGroup(group)}
                    className={`w-full flex items-center gap-3.5 p-3.5 rounded-2xl border text-left transition duration-200 group active:scale-[0.99] ${
                      isSelected
                        ? 'bg-indigo-500/10 border-indigo-500/30 text-slate-100 shadow-md shadow-indigo-500/5'
                        : 'bg-transparent border-transparent hover:bg-slate-900/40 hover:border-slate-800/40 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {/* Avatar */}
                    <div className="w-10 h-10 shrink-0 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-slate-300 text-xs shadow-inner overflow-hidden">
                      {group.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={group.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                      ) : group.isPrivate ? (
                        <User className="w-4 h-4 text-slate-500" />
                      ) : (
                        <Users className="w-4 h-4 text-slate-500" />
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-center mb-0.5">
                        <span className="font-semibold truncate text-xs text-slate-200 group-hover:text-white transition">
                          {group.name}
                        </span>
                        {group.unreadCount > 0 && (
                          <span className="shrink-0 px-2 py-0.5 bg-indigo-500 text-white text-[9px] font-bold rounded-full animate-pulse">
                            {group.unreadCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 truncate">
                        {group.lastMessage 
                          ? `${group.lastMessage.sender.name}: ${group.lastMessage.content}` 
                          : group.description || 'Tap to open thread'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Chat window */}
        <div className="flex-1 flex flex-col bg-slate-900/20 border border-slate-800/80 rounded-3xl overflow-hidden backdrop-blur-xl shadow-2xl">
          
          {/* Header */}
          {selectedGroup ? (
            <div className="px-6 py-4 border-b border-slate-800/60 bg-slate-950/20 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-200">{selectedGroup.name}</h2>
                <p className="text-[10px] text-slate-500">
                  {selectedGroup.isPrivate ? 'Direct Message' : 'Public Announcement Channel'}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-12 text-slate-500">
              <MessageSquare className="w-12 h-12 text-slate-800 mb-3 animate-bounce" />
              <h3 className="text-sm font-bold text-slate-300">Start a Conversation</h3>
              <p className="text-xs text-slate-600 mt-1 max-w-xs leading-relaxed">
                Select an active class, grade group, or open a staff profile to initiate direct messages.
              </p>
            </div>
          )}

          {/* Messages List */}
          {selectedGroup && (
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {messagesLoading ? (
                <div className="flex h-full items-center justify-center text-slate-500 italic text-xs">
                  Loading message logs...
                </div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-slate-600 italic text-xs">
                  No messages in this conversation yet. Send a greetings!
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender.id === currentUser?.id;
                  return (
                    <div key={msg.id} className={`flex gap-3 max-w-[80%] ${isMe ? 'ml-auto flex-row-reverse' : ''}`}>
                      
                      {/* Avatar */}
                      <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center font-bold text-slate-400 text-[10px] overflow-hidden shadow-inner">
                        {msg.sender.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={msg.sender.avatarUrl} alt="Avatar" className="w-full h-full object-cover" />
                        ) : (
                          getInitials(msg.sender.name)
                        )}
                      </div>

                      {/* Content Bubble */}
                      <div className="space-y-1">
                        <div className={`flex items-center gap-2 text-[10px] text-slate-500 ${isMe ? 'justify-end' : ''}`}>
                          <span className="font-semibold text-slate-400">{msg.sender.name}</span>
                          <span className="font-mono text-[9px]">
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>

                        <div className={`p-3.5 rounded-2xl text-xs space-y-2.5 ${
                          isMe 
                            ? 'bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white rounded-tr-none' 
                            : 'bg-slate-850 text-slate-200 border border-slate-800/80 rounded-tl-none'
                        }`}>
                          {/* File Attachment Renderers */}
                          {msg.type === 'PHOTO' && msg.fileUrl && (
                            <div className="rounded-xl overflow-hidden border border-slate-950/20 max-w-xs bg-slate-950/40">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={msg.fileUrl} alt="Attachment" className="max-h-60 object-contain hover:scale-[1.02] transition duration-200" />
                            </div>
                          )}

                          {msg.type === 'VIDEO' && msg.fileUrl && (
                            <div className="rounded-xl overflow-hidden border border-slate-950/20 max-w-xs bg-slate-950">
                              <video src={msg.fileUrl} controls className="max-h-60 w-full object-contain">
                                Your browser does not support video play.
                              </video>
                            </div>
                          )}

                          {msg.type === 'DOCUMENT' && msg.fileUrl && (
                            <a 
                              href={msg.fileUrl} 
                              target="_blank" 
                              rel="noreferrer"
                              className="flex items-center gap-3 p-3 bg-slate-950/30 hover:bg-slate-950/50 border border-slate-950/20 rounded-xl transition duration-150 text-left min-w-[200px]"
                            >
                              <FileText className="w-6 h-6 text-indigo-400 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <p className="text-xxs font-bold truncate text-slate-300">
                                  {msg.fileMetadata?.name || 'document.pdf'}
                                </p>
                                <span className="text-[9px] text-slate-500 block font-mono">
                                  {msg.fileMetadata?.size 
                                    ? `${(msg.fileMetadata.size / 1024).toFixed(1)} KB` 
                                    : 'Attachment file'}
                                </span>
                              </div>
                            </a>
                          )}

                          {msg.content && <p className="leading-relaxed whitespace-pre-wrap">{msg.content}</p>}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>
          )}

          {/* Error Prompt */}
          {errorMsg && (
            <div className="px-6 py-2 bg-rose-500/10 border-t border-b border-rose-500/20 text-rose-400 text-xxs flex justify-between items-center">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)}><X className="w-3.5 h-3.5" /></button>
            </div>
          )}

          {/* Footer Input Form */}
          {selectedGroup && (
            <form onSubmit={handleSendMessage} className="p-4 border-t border-slate-800/60 bg-slate-950/10 flex flex-col gap-2">
              
              {/* Selected File Badge */}
              {attachment && (
                <div className="flex items-center gap-2 p-2 bg-indigo-500/10 border border-indigo-500/20 rounded-xl text-xxs text-indigo-300 font-mono w-fit animate-in slide-in-from-bottom duration-250">
                  <FileText className="w-3.5 h-3.5" />
                  <span className="truncate max-w-xs">{attachment.name}</span>
                  <span className="text-[10px] text-indigo-500">({attachmentType})</span>
                  <button 
                    type="button" 
                    onClick={() => {
                      setAttachment(null);
                      setAttachmentType('TEXT');
                    }}
                    className="p-0.5 hover:bg-indigo-500/20 rounded-lg text-rose-400 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {/* Input row */}
              <div className="flex items-center gap-3">
                {/* File picker */}
                <label className="flex items-center justify-center w-11 h-11 bg-slate-900 border border-slate-800 hover:bg-slate-850 hover:border-slate-700 rounded-xl cursor-pointer text-slate-400 hover:text-slate-200 transition shrink-0 active:scale-[0.96]">
                  <input
                    type="file"
                    className="hidden"
                    onChange={handleFileChange}
                    accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx"
                  />
                  <Paperclip className="w-4 h-4" />
                </label>

                <input
                  type="text"
                  placeholder="Type a message..."
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  disabled={uploading}
                  className="flex-1 bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-slate-200 placeholder:text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 text-xs"
                />

                <button
                  type="submit"
                  disabled={uploading || (!inputText.trim() && !attachment)}
                  className="flex items-center justify-center w-11 h-11 bg-gradient-to-tr from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-40 text-white rounded-xl shadow-lg shadow-indigo-500/10 shrink-0 transition active:scale-[0.96]"
                >
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </div>
            </form>
          )}

        </div>
      </div>
    </main>
  );
}
