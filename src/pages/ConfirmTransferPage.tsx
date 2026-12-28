import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Home,
  Info,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { TransferStepper } from '../components/common/TransferStepper';
import { useCoriapay } from '../context/CoriapayContext';
import { formatDateTime, formatFcfa } from '../utils/format';
import { generateCoriapayPdf } from '../utils/pdfReceipt';

export function ConfirmTransferPage() {
  const { navigate, selectedTransaction, countries, pushToast } = useCoriapay();
  const [copied, setCopied] = useState(false);

  if (!selectedTransaction) {
    return (
      <AppShell title="Confirmation de demande">
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-10 text-center">
          <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mb-4">
            Aucune demande active à confirmer pour le moment.
          </p>
          <button
            type="button"
            onClick={() => navigate('new-transfer')}
            className="px-5 py-2.5 rounded-xl bg-[#123D2B] text-white text-sm font-semibold cursor-pointer"
          >
            Créer une demande de transfert
          </button>
        </div>
      </AppShell>
    );
  }

  const tx = selectedTransaction;
  const srcCountry = countries.find((c) => c.code === tx.sourceCountry);
  const dstCountry = countries.find((c) => c.code === tx.destCountry);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(tx.reference);
      setCopied(true);
      pushToast('success', 'Référence copiée.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      pushToast('info', tx.reference);
    }
  };

  const handleDownloadPdf = () => {
    generateCoriapayPdf('REQUEST_CONFIRMATION', tx, countries);
    pushToast('success', 'Confirmation de demande PDF téléchargée.');
  };

  return (
    <AppShell
      title="Confirmation de la demande de transfert"
      subtitle="Vérifiez les informations de votre demande avant de procéder au paiement"
    >
      <div className="space-y-6">
        <TransferStepper currentStep={2} />

        {/* Success Banner */}
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-7 text-center">
          <div className="w-14 h-14 rounded-full bg-[#27AE60] text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-[#27AE60]/25">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#123D2B] dark:text-white">
            Votre demande a bien été enregistrée !
          </h2>
          <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mt-1.5 max-w-xl mx-auto">
            Vérifiez les informations ci-dessous avant de procéder au paiement. Cette demande ne constitue pas encore un paiement confirmé.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#F28C28] text-white text-xs font-bold">
            <Clock className="w-3.5 h-3.5" />
            PAIEMENT EN ATTENTE
          </div>
        </div>

        {/* Reference Bar */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-8 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">Référence de votre demande</div>
              <div className="font-mono font-extrabold text-xl sm:text-2xl text-[#123D2B] dark:text-white mt-0.5">
                {tx.reference}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] text-xs font-bold text-[#123D2B] dark:text-white hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] transition-colors cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copié' : 'Copier'}
            </button>
          </div>
          <div className="md:col-span-4 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
            <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">Date et heure de création</div>
            <div className="text-sm font-bold text-[#123D2B] dark:text-white mt-1">
              {formatDateTime(tx.createdAt)}
            </div>
            <div className="text-[11px] text-[#16834B] dark:text-[#52D187] font-semibold mt-1 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Référence générée côté serveur
            </div>
          </div>
        </div>

        {/* Main Recap Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6 space-y-5">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Récapitulatif de votre transfert
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B]">
                  <div className="text-[11px] font-bold text-[#16834B] uppercase mb-1">Départ</div>
                  <div className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                    {srcCountry?.flag} {srcCountry?.name || tx.sourceCountry}
                  </div>
                  <div className="text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mt-1">
                    {tx.sourceOperatorName}
                  </div>
                  <div className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-0.5 font-mono">
                    {tx.senderPhone}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B]">
                  <div className="text-[11px] font-bold text-[#F28C28] uppercase mb-1">Destination</div>
                  <div className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                    {dstCountry?.flag} {dstCountry?.name || tx.destCountry}
                  </div>
                  <div className="text-xs font-semibold text-[#4B5B52] dark:text-[#A9BEB2] mt-1">
                    {tx.destOperatorName}
                  </div>
                  <div className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-0.5 font-mono">
                    {tx.recipientPhone}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-[#607368] uppercase">Bénéficiaire</div>
                  <div className="font-bold text-sm text-[#123D2B] dark:text-white">{tx.recipientName}</div>
                  <div className="text-xs font-mono text-[#607368] dark:text-[#9CB3A6]">{tx.recipientPhone}</div>
                </div>
                <span className="text-xs font-semibold text-[#16834B] dark:text-[#52D187]">
                  Montant estimé reçu : {formatFcfa(tx.estimatedReceived || tx.amount)}
                </span>
              </div>

              <div className="space-y-2 text-sm pt-2 border-t border-[#EDF2EF] dark:border-[#1E362B]">
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Montant à transférer</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(tx.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Frais de transfert</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(tx.fee)}</span>
                </div>
                <div className="rounded-xl bg-[#ECF6F0] dark:bg-[#163024] p-3.5 flex items-center justify-between mt-2">
                  <span className="font-display font-bold text-sm text-[#123D2B] dark:text-white">Total à payer</span>
                  <span className="font-mono font-extrabold text-xl text-[#123D2B] dark:text-[#6EE7A0] tabular-nums">
                    {formatFcfa(tx.totalToPay)}
                  </span>
                </div>
              </div>
            </div>

            {/* Operation State Timeline */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                État de votre opération
              </h3>
              <div className="space-y-3">
                {[
                  { n: '01', label: 'Demande enregistrée', desc: 'Votre demande a bien été créée.', state: 'TERMINÉ', cls: 'bg-[#16834B] text-white' },
                  { n: '02', label: 'Déclaration & vérification du paiement', desc: 'En attente de votre paiement.', state: 'EN ATTENTE', cls: 'bg-[#F28C28] text-white' },
                  { n: '03', label: 'Traitement du transfert', desc: 'Démarre après confirmation réelle du paiement.', state: 'À VENIR', cls: 'bg-[#EEF3EF] dark:bg-[#1A3327] text-[#607368] dark:text-[#9CB3A6]' },
                  { n: '04', label: 'Transfert terminé', desc: 'Le montant sera crédité au bénéficiaire.', state: 'À VENIR', cls: 'bg-[#EEF3EF] dark:bg-[#1A3327] text-[#607368] dark:text-[#9CB3A6]' },
                ].map((s) => (
                  <div key={s.n} className="flex items-center justify-between gap-3 py-2 border-b border-[#EDF2EF] dark:border-[#1E362B] last:border-0">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs font-bold text-[#123D2B] dark:text-white">{s.n}</span>
                      <div>
                        <div className="text-sm font-semibold text-[#123D2B] dark:text-white">{s.label}</div>
                        <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">{s.desc}</div>
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap ${s.cls}`}>
                      {s.state}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Actions */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-3">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Résumé financier
              </h3>
              <div className="space-y-2 text-sm pb-3 border-b border-[#EDF2EF] dark:border-[#1E362B]">
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Montant</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(tx.amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#607368] dark:text-[#9CB3A6]">Frais</span>
                  <span className="font-mono font-bold tabular-nums">{formatFcfa(tx.fee)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#123D2B] dark:text-white pt-1">
                  <span>Total à payer</span>
                  <span className="font-mono tabular-nums">{formatFcfa(tx.totalToPay)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigate('payment')}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors cursor-pointer"
              >
                Procéder au paiement
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#16834B] text-[#16834B] dark:text-[#52D187] text-xs font-bold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Télécharger le récapitulatif (PDF)
              </button>

              <button
                type="button"
                onClick={() => navigate('dashboard')}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#DCE5DF] dark:border-[#244134] text-xs font-semibold hover:bg-[#F4F8F5] dark:hover:bg-[#162B22] transition-colors cursor-pointer"
              >
                <Home className="w-4 h-4" />
                Retour au tableau de bord
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="w-full inline-flex items-center justify-center gap-2 py-2 text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                Partager la référence
              </button>
            </div>

            <div className="rounded-2xl bg-[#FFF6EB] dark:bg-[#2F2010] border border-[#F28C28]/40 p-4 flex items-start gap-3 text-xs text-[#7D4106] dark:text-[#FCD9B6]">
              <Info className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold mb-1">Important</div>
                Conservez votre référence <span className="font-mono font-bold">{tx.reference}</span>. Elle vous permettra de suivre votre demande et d’échanger avec notre assistance.
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
