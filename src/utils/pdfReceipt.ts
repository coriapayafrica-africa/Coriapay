import { jsPDF } from 'jspdf';
import type { Country, RefundRecord, TransferTransaction } from '../types/coriapay';
import { formatDateTime, formatFcfa } from './format';
import { OFFICIAL_SLOGAN } from '../config/catalogSeed';

export type ReceiptDocumentType =
  | 'REQUEST_CONFIRMATION'
  | 'PAYMENT_CONFIRMATION'
  | 'TRANSFER_COMPLETED'
  | 'REFUND_DOCUMENT';

const DOC_TITLES: Record<ReceiptDocumentType, string> = {
  REQUEST_CONFIRMATION: 'CONFIRMATION DE DEMANDE DE TRANSFERT',
  PAYMENT_CONFIRMATION: 'CONFIRMATION DE PAIEMENT VÉRIFIÉ',
  TRANSFER_COMPLETED: 'REÇU OFFICIEL DE TRANSFERT TERMINÉ',
  REFUND_DOCUMENT: 'ATTESTATION DE REMBOURSEMENT',
};

const DOC_DISCLAIMERS: Record<ReceiptDocumentType, string> = {
  REQUEST_CONFIRMATION:
    'Ce document atteste uniquement l’enregistrement de votre demande. Il ne vaut pas preuve de paiement ni de transfert exécuté.',
  PAYMENT_CONFIRMATION:
    'Votre paiement a été vérifié par l’équipe CORIAPAY. Le transfert vers le bénéficiaire est en cours d’exécution.',
  TRANSFER_COMPLETED:
    'Ce reçu certifie que le transfert a été exécuté et marqué comme terminé par l’administration CORIAPAY.',
  REFUND_DOCUMENT:
    'Ce document confirme l’opération de remboursement autorisée et journalisée dans la trésorerie CORIAPAY.',
};

export function generateCoriapayPdf(
  docType: ReceiptDocumentType,
  tx: TransferTransaction,
  countries: Country[],
  refund?: RefundRecord
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const srcCountry = countries.find((c) => c.code === tx.sourceCountry);
  const dstCountry = countries.find((c) => c.code === tx.destCountry);

  // Header band (#123D2B)
  doc.setFillColor(18, 61, 43);
  doc.rect(0, 0, 210, 38, 'F');

  // Accent stripe (#F28C28)
  doc.setFillColor(242, 140, 40);
  doc.rect(0, 38, 210, 2.5, 'F');

  // Wordmark CORIAPAY
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(255, 255, 255);
  doc.text('CORIA', 18, 20);
  doc.setTextColor(242, 140, 40);
  doc.text('PAY', 44, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 238, 228);
  doc.text(OFFICIAL_SLOGAN, 18, 28);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(tx.reference, 192, 20, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(210, 230, 218);
  doc.text(formatDateTime(tx.createdAt), 192, 27, { align: 'right' });

  // Title block
  doc.setTextColor(18, 61, 43);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(DOC_TITLES[docType], 18, 56);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(70, 86, 78);
  doc.text(`Statut officiel : ${tx.status}  |  Paiement : ${tx.paymentStatus}`, 18, 63);

  // Subtle box for financial summary
  doc.setFillColor(247, 249, 247);
  doc.setDrawColor(212, 226, 218);
  doc.roundedRect(18, 72, 174, 40, 3, 3, 'FD');

  const drawRow = (label: string, value: string, y: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11.5 : 10);
    doc.setTextColor(bold ? 18 : 65, bold ? 61 : 80, bold ? 43 : 72);
    doc.text(label, 25, y);
    doc.text(value, 185, y, { align: 'right' });
  };

  drawRow('Montant du transfert', formatFcfa(tx.amount), 84);
  drawRow('Frais de service CORIAPAY', formatFcfa(tx.fee), 93);
  doc.setDrawColor(212, 226, 218);
  doc.line(25, 98, 185, 98);
  drawRow(
    docType === 'REFUND_DOCUMENT' && refund
      ? 'Montant remboursé'
      : 'Total à payer / payé',
    formatFcfa(docType === 'REFUND_DOCUMENT' && refund ? refund.amount : tx.totalToPay),
    106,
    true
  );

  // Corridor & Parties
  let y = 128;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(18, 61, 43);
  doc.text('Détails de l’opération', 18, y);
  y += 4;
  doc.setDrawColor(22, 131, 75);
  doc.line(18, y, 60, y);
  y += 10;

  const details: Array<[string, string]> = [
    ['Pays de départ', `${srcCountry?.name || tx.sourceCountry} (${srcCountry?.dialCode || ''})`],
    ['Opérateur de départ', tx.sourceOperatorName || tx.sourceOperatorId],
    ['Expéditeur', `${tx.senderName || '--'} — ${tx.senderPhone || '--'}`],
    ['Pays de destination', `${dstCountry?.name || tx.destCountry} (${dstCountry?.dialCode || ''})`],
    ['Opérateur de réception', tx.destOperatorName || tx.destOperatorId],
    ['Bénéficiaire', `${tx.recipientName || '--'} — ${tx.recipientPhone || '--'}`],
    ['Montant estimé reçu', formatFcfa(tx.estimatedReceived || tx.amount)],
    ['Règle tarifaire appliquée', tx.pricingRuleId || '--'],
  ];

  if (docType === 'REFUND_DOCUMENT' && refund) {
    details.push(['Référence remboursement', refund.reference]);
    details.push(['Motif du remboursement', refund.reason]);
    details.push(['Statut remboursement', refund.status]);
  }

  for (const [k, v] of details) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(92, 108, 100);
    doc.text(k, 18, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(32, 43, 37);
    doc.text(String(v), 192, y, { align: 'right' });
    doc.setDrawColor(235, 240, 237);
    doc.line(18, y + 3, 192, y + 3);
    y += 10;
  }

  // Legal / Responsibility disclaimer
  const boxY = Math.max(y + 8, 224);
  doc.setFillColor(255, 247, 237);
  doc.setDrawColor(242, 140, 40);
  doc.roundedRect(18, boxY, 174, 24, 3, 3, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(180, 90, 10);
  doc.text('Mention importante', 24, boxY + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(95, 60, 20);
  const split = doc.splitTextToSize(DOC_DISCLAIMERS[docType], 162);
  doc.text(split, 24, boxY + 14);

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(115, 130, 122);
  doc.text(
    'CORIAPAY — Ne communiquez jamais votre code PIN, votre mot de passe Mobile Money ou votre code OTP.',
    105,
    279,
    { align: 'center' }
  );
  doc.text(
    `Document généré le ${new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date())}  ·  support@coriapay.com`,
    105,
    285,
    { align: 'center' }
  );

  const safeRef = tx.reference.replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`CORIAPAY_${docType}_${safeRef}.pdf`);
}
