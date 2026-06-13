import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { ReactNode } from 'react';
import '../globals.css';

interface LayoutProps {
  children: ReactNode;
  params: { locale: string };
}

export const metadata = {
  title: 'EnrollApp - Premium Childcare & Early Education Institute Management',
  description: 'Manage enrollments, classes, children, and invoices effortlessly.',
};

export default async function LocaleLayout({ children, params: { locale } }: LayoutProps) {
  const messages = await getMessages();

  return (
    <html lang={locale}>
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <NextIntlClientProvider messages={messages}>
          {children}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
