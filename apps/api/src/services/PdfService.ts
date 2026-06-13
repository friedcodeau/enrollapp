import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

export class PdfService {
  async generateInvoicePdf(
    invoice: any,
    organization: any,
    child: any,
    parent: any,
    lineItems: any[]
  ): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    
    // A4 Size: 595.276 pt x 841.89 pt
    const page = pdfDoc.addPage([595.276, 841.89]);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Draw header background (Dark slate theme matching the app UI)
    page.drawRectangle({
      x: 0,
      y: 740,
      width: 595.276,
      height: 102,
      color: rgb(0.06, 0.09, 0.16), // Slate-950
    });

    // Draw brand name
    page.drawText(organization.name.toUpperCase(), {
      x: 40,
      y: 790,
      size: 18,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText('PRESCHOOL & DAYCARE BILLING SYSTEM', {
      x: 40,
      y: 772,
      size: 8,
      font: fontRegular,
      color: rgb(0.63, 0.63, 0.70),
    });

    // Draw INVOICE title
    page.drawText('INVOICE', {
      x: 450,
      y: 785,
      size: 24,
      font: fontBold,
      color: rgb(0.38, 0.40, 0.95), // Indigo-400
    });

    // Draw invoice meta details
    page.drawText(`Invoice ID: INV-${invoice.id.substring(0, 8).toUpperCase()}`, {
      x: 40,
      y: 700,
      size: 10,
      font: fontBold,
      color: rgb(0.1, 0.1, 0.1),
    });

    const formatDate = (d: Date) => 
      new Date(d).toLocaleDateString('en-US', { dateStyle: 'medium' });

    page.drawText(`Issue Date: ${formatDate(invoice.issueDate)}`, {
      x: 40,
      y: 680,
      size: 9,
      font: fontRegular,
      color: rgb(0.3, 0.3, 0.3),
    });

    page.drawText(`Due Date: ${formatDate(invoice.dueDate)}`, {
      x: 40,
      y: 665,
      size: 9,
      font: fontBold,
      color: rgb(0.3, 0.3, 0.3),
    });

    // Draw school contact info
    page.drawText('FROM:', { x: 380, y: 700, size: 8, font: fontBold, color: rgb(0.5, 0.5, 0.5) });
    page.drawText(organization.name, { x: 380, y: 685, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText(organization.address || 'Preschool Campus', { x: 380, y: 672, size: 8, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(organization.phone || 'Contact Phone', { x: 380, y: 659, size: 8, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });

    // Draw recipient details
    page.drawText('BILL TO:', { x: 40, y: 610, size: 8, font: fontBold, color: rgb(0.5, 0.5, 0.5) });
    const parentName = parent.profile 
      ? `${parent.profile.firstName} ${parent.profile.lastName}` 
      : parent.email;
    page.drawText(parentName, { x: 40, y: 595, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText(`Email: ${parent.email}`, { x: 40, y: 580, size: 9, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(`Child: ${child.firstName} ${child.lastName}`, { x: 40, y: 565, size: 9, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });

    // Draw line items table headers
    page.drawRectangle({
      x: 40,
      y: 510,
      width: 515,
      height: 20,
      color: rgb(0.95, 0.95, 0.98),
    });

    page.drawText('Description', { x: 50, y: 516, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Qty', { x: 300, y: 516, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Unit Price', { x: 380, y: 516, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Total', { x: 480, y: 516, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });

    let currentY = 485;
    const formatCurrency = (cents: number) => `$${(cents / 100).toFixed(2)}`;

    for (const item of lineItems) {
      page.drawText(item.description, { x: 50, y: currentY, size: 9, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(String(item.quantity), { x: 300, y: currentY, size: 9, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(formatCurrency(item.unitAmount), { x: 380, y: currentY, size: 9, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(formatCurrency(item.amount), { x: 480, y: currentY, size: 9, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
      
      // Draw item dividing line
      page.drawLine({
        start: { x: 40, y: currentY - 8 },
        end: { x: 555, y: currentY - 8 },
        thickness: 0.5,
        color: rgb(0.9, 0.9, 0.9),
      });

      currentY -= 25;
    }

    // Draw totals block
    currentY -= 15;
    page.drawText('Subtotal:', { x: 380, y: currentY, size: 9, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(formatCurrency(invoice.subtotal), { x: 480, y: currentY, size: 9, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });

    currentY -= 20;
    page.drawText('Tax (0%):', { x: 380, y: currentY, size: 9, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });
    page.drawText(formatCurrency(invoice.tax), { x: 480, y: currentY, size: 9, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });

    currentY -= 25;
    page.drawRectangle({
      x: 370,
      y: currentY - 8,
      width: 185,
      height: 25,
      color: rgb(0.95, 0.95, 0.98),
    });
    
    page.drawText('Total Amount:', { x: 380, y: currentY, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText(formatCurrency(invoice.total), { x: 480, y: currentY, size: 10, font: fontBold, color: rgb(0.38, 0.40, 0.95) });

    // Branded bottom slogan
    page.drawText('Thank you for partnering with us in your child\'s learning and development!', {
      x: 40,
      y: 80,
      size: 9,
      font: fontRegular,
      color: rgb(0.5, 0.5, 0.5),
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }

  async generateFinancialSummaryPdf(
    invoices: any[],
    payments: any[],
    organization: any,
    periodName: string
  ): Promise<Buffer> {
    const pdfDoc = await PDFDocument.create();
    
    // A4 Size: 595.276 pt x 841.89 pt
    const page = pdfDoc.addPage([595.276, 841.89]);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Draw header background (Dark slate theme matching the app UI)
    page.drawRectangle({
      x: 0,
      y: 740,
      width: 595.276,
      height: 102,
      color: rgb(0.06, 0.09, 0.16), // Slate-950
    });

    // Draw brand name
    page.drawText(organization.name.toUpperCase(), {
      x: 40,
      y: 790,
      size: 18,
      font: fontBold,
      color: rgb(1, 1, 1),
    });

    page.drawText('PRESCHOOL & DAYCARE BILLING SYSTEM', {
      x: 40,
      y: 772,
      size: 8,
      font: fontRegular,
      color: rgb(0.63, 0.63, 0.70),
    });

    // Draw title
    page.drawText('FINANCIAL REPORT', {
      x: 380,
      y: 785,
      size: 18,
      font: fontBold,
      color: rgb(0.38, 0.40, 0.95), // Indigo-400
    });

    // Draw meta details
    page.drawText(`Campaign Period: ${periodName}`, { x: 40, y: 700, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText(`Date Generated: ${new Date().toLocaleDateString('en-US', { dateStyle: 'medium' })}`, { x: 40, y: 685, size: 9, font: fontRegular, color: rgb(0.3, 0.3, 0.3) });

    // Calculate overall aggregates
    const totalInvoiced = invoices.reduce((acc, inv) => acc + inv.total, 0);
    const totalCollected = invoices.reduce((acc, inv) => acc + inv.paidAmount, 0);
    const totalOutstanding = totalInvoiced - totalCollected;

    const formatCurrency = (cents: number) => `$${(cents / 100).toFixed(2)}`;

    // Draw aggregations cards
    // 1. Total Invoiced
    page.drawRectangle({ x: 40, y: 600, width: 155, height: 60, color: rgb(0.95, 0.95, 0.98) });
    page.drawText('TOTAL INVOICED', { x: 50, y: 642, size: 8, font: fontBold, color: rgb(0.4, 0.4, 0.5) });
    page.drawText(formatCurrency(totalInvoiced), { x: 50, y: 615, size: 14, font: fontBold, color: rgb(0.1, 0.1, 0.1) });

    // 2. Total Collected
    page.drawRectangle({ x: 210, y: 600, width: 155, height: 60, color: rgb(0.95, 0.95, 0.98) });
    page.drawText('TOTAL COLLECTED', { x: 220, y: 642, size: 8, font: fontBold, color: rgb(0.4, 0.4, 0.5) });
    page.drawText(formatCurrency(totalCollected), { x: 220, y: 615, size: 14, font: fontBold, color: rgb(16 / 255, 185 / 255, 129 / 255) }); // Emerald

    // 3. Total Outstanding
    page.drawRectangle({ x: 380, y: 600, width: 175, height: 60, color: rgb(0.95, 0.95, 0.98) });
    page.drawText('TOTAL OUTSTANDING', { x: 390, y: 642, size: 8, font: fontBold, color: rgb(0.4, 0.4, 0.5) });
    page.drawText(formatCurrency(totalOutstanding), { x: 390, y: 615, size: 14, font: fontBold, color: rgb(239 / 255, 68 / 255, 68 / 255) }); // Rose

    // Draw table headers for list of invoices
    page.drawText('INVOICES SUMMARY LEDGER', { x: 40, y: 555, size: 10, font: fontBold, color: rgb(0.1, 0.1, 0.1) });

    page.drawRectangle({
      x: 40,
      y: 525,
      width: 515,
      height: 20,
      color: rgb(0.95, 0.95, 0.98),
    });

    page.drawText('Invoice ID', { x: 50, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Parent Name', { x: 140, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Child', { x: 280, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Invoiced', { x: 380, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Collected', { x: 440, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
    page.drawText('Status', { x: 505, y: 531, size: 8, font: fontBold, color: rgb(0.1, 0.1, 0.1) });

    let currentY = 500;
    const maxItems = 15;
    const itemsToShow = invoices.slice(0, maxItems);

    for (const inv of itemsToShow) {
      const parentName = inv.parent?.profile 
        ? `${inv.parent.profile.firstName} ${inv.parent.profile.lastName}` 
        : inv.parent?.email || 'N/A';
      
      const childName = inv.child 
        ? `${inv.child.firstName} ${inv.child.lastName}` 
        : 'N/A';

      const shortId = `INV-${inv.id.substring(0, 8).toUpperCase()}`;

      page.drawText(shortId, { x: 50, y: currentY, size: 8, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(parentName.substring(0, 24), { x: 140, y: currentY, size: 8, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(childName.substring(0, 18), { x: 280, y: currentY, size: 8, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(formatCurrency(inv.total), { x: 380, y: currentY, size: 8, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(formatCurrency(inv.paidAmount), { x: 440, y: currentY, size: 8, font: fontRegular, color: rgb(0.2, 0.2, 0.2) });
      page.drawText(inv.status, { x: 505, y: currentY, size: 8, font: fontBold, color: inv.status === 'PAID' ? rgb(16/255, 185/255, 129/255) : rgb(245/255, 158/255, 11/255) });
      
      page.drawLine({
        start: { x: 40, y: currentY - 6 },
        end: { x: 555, y: currentY - 6 },
        thickness: 0.5,
        color: rgb(0.9, 0.9, 0.9),
      });

      currentY -= 22;
    }

    if (invoices.length > maxItems) {
      page.drawText(`* Showing first ${maxItems} invoices. Total of ${invoices.length} invoices registered.`, {
        x: 40,
        y: currentY - 10,
        size: 8,
        font: fontRegular,
        color: rgb(0.5, 0.5, 0.5),
      });
    }

    // Bottom brand stamp
    page.drawText(`Sunny Days Daycare Reports system. Generated on ${new Date().toLocaleString()}`, {
      x: 40,
      y: 45,
      size: 7,
      font: fontRegular,
      color: rgb(0.6, 0.6, 0.6),
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }
}
