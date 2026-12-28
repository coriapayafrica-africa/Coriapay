import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Download,
  Eye,
  History,
  Search,
  X,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { PaymentStatusBadge, TxStatusBadge } from '../components/common/StatusBadge';
import { useCoriapay } from '../context/CoriapayContext';
import { fetchTransactionHistory } from '../services/coriapayApi';
import type {
  TransactionHistoryEvent,
  TransactionStatus,
  TransferTransaction,
} from '../types/coriapay';
import { formatDateTime, formatFcfa } from '../utils/format';
import { generateCoriapayPdf, type ReceiptDocumentType } from '../utils/pdfReceipt';

const FILTER_TABS: Array<{ id: 'ALL' | TransactionStatus; label: string }> = [
  { id: 'ALL', label: 'Toutes' },
  { id: 'EN_ATTENTE', label: 'En attente' },
  { id: 'EN_VERIFICATION', label: 'En vérification' },
  { id: 'EN_TRAITEMENT', label: 'En traitement' },
  { id: 'TERMINEE', label: 'Terminées' },
  { id: 'REJETEE', label: 'Rejetées' },
];

export function TransactionsPage({ mode = 'all' }: { mode?: 'all' | 'history' }) {
  const {
    navigate,
    transactions,
    countries,
    selectedTransaction,
    setSelectedTransaction,
    pushToast,
  } = useCoriapay();

  const [queryText, setQueryText] = useState('');
  const [filter, setFilter] = useState<'ALL' | TransactionStatus>(
    mode === 'history' ? 'TERMINEE' : 'ALL'
  );
  const [detailTx, setDetailTx] = useState<TransferTransaction | null>(null);
  const [historyEvents, setHistoryEvents] = useState<TransactionHistoryEvent[]>([]);
  const [loadingHist, setLoadingHist] = useState(false);

  useEffect(() => {
    if (selectedTransaction && mode === 'all') {
      setDetailTx(selectedTransaction);
    }
  }, [selectedTransaction, mode]);

  useEffect(() => {
    if (!detailTx) {
      setHistoryEvents([]);
      return;
    }
    setLoadingHist(true);
    fetchTransactionHistory(detailTx.id)
      .then(setHistoryEvents)
      .catch(() => setHistoryEvents([]))
      .finally(() => setLoadingHist(false));
  }, [detailTx]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (mode === 'history' && !['TERMINEE', 'REJETEE'].includes(tx.status)) {
        return false;
      }
      if (filter !== 'ALL' && tx.status !== filter) return false;
      if (!q) return true;
      return (
        tx.reference.toLowerCase().includes(q) ||
        tx.recipientName.toLowerCase().includes(q) ||
        tx.destCountry.toLowerCase().includes(q)
      );
    });
  }, [filter, mode, queryText, transactions]);

  const activeList = filtered.filter((t) =>
    ['EN_ATTENTE', 'EN_VERIFICATION', 'EN_TRAITEMENT'].includes(t.status)
  );
  const historyList = filtered.filter((t) =>
    ['TERMINEE', 'REJETEE'].includes(t.status)
  );

  const handleDownload = (tx: TransferTransaction, docType: ReceiptDocumentType) => {
    generateCoriapayPdf(docType, tx, countries);
    pushToast('success', 'Document PDF téléchargé.');
  };

  return (
    <AppShell
      title={mode === 'history' ? 'Historique de mes transferts' : 'Suivi de mes transferts'}
      subtitle="Retrouvez toutes les informations et suivez chaque étape de vos opérations"
    >
      <div className="space-y-5">
        {/* Search & Filters */}
        <div className="space-y-3">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-[#607368] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Rechercher par référence COR-2026-... ou bénéficiaire"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] text-sm focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {FILTER_TABS.filter((tab) =>
              mode === 'history' ? ['ALL', 'TERMINEE', 'REJETEE'].includes(tab.id) : true
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#123D2B] text-white border-[#123D2B]'
                    : 'bg-white dark:bg-[#12221B] text-[#4B5B52] dark:text-[#BFD3C7] border-[#DCE5DF] dark:border-[#1E362B] hover:border-[#16834B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active transfers */}
        {mode !== 'history' && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
            <div className="mb-4">
              <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                Mes transferts en cours
              </h2>
              <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                Vos opérations actuelles et leur progression en temps réel.
              </p>
            </div>

            {activeList.length === 0 ? (
              <div className="py-10 text-center">
                <div className="w-14 h-14 rounded-full bg-[#EDF5F0] dark:bg-[#183326] text-[#16834B] flex items-center justify-center mx-auto mb-3">
                  <Clock className="w-7 h-7" />
                </div>
                <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Vous n’avez aucun transfert en cours.
                </div>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1 mb-4">
                  Commencez une opération avec CORIAPAY dès maintenant.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('new-transfer')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-bold hover:bg-[#DC7B1E] transition-colors cursor-pointer"
                >
                  Nouveau transfert
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <TransactionTable
                rows={activeList}
                onSelect={(tx) => setDetailTx(tx)}
                onPay={(tx) => {
                  setSelectedTransaction(tx);
                  navigate('payment');
                }}
              />
            )}
          </div>
        )}

        {/* History */}
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
              Historique de mes transferts
            </h2>
            <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
              Retrouvez l’ensemble de vos opérations terminées ou rejetées.
            </p>
          </div>
          {historyList.length === 0 ? (
            <div className="py-10 text-center">
              <div className="w-14 h-14 rounded-full bg-[#EDF5F0] dark:bg-[#183326] text-[#607368] flex items-center justify-center mx-auto mb-3">
                <History className="w-7 h-7" />
              </div>
              <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Aucun transfert dans l’historique.
              </div>
              <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1">
                Vos transferts terminés et rejetés apparaîtront ici.
              </p>
            </div>
          ) : (
            <TransactionTable
              rows={historyList}
              onSelect={(tx) => setDetailTx(tx)}
              onPay={() => undefined}
            />
          )}
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {detailTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#DCE5DF] dark:border-[#1E362B]">
              <div>
                <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">Détail du transfert</div>
                <h3 className="font-mono font-extrabold text-xl text-[#123D2B] dark:text-white">
                  {detailTx.reference}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailTx(null)}
                className="p-2 rounded-lg hover:bg-[#F4F8F5] dark:hover:bg-[#183326] cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TxStatusBadge status={detailTx.status} />
              <PaymentStatusBadge status={detailTx.paymentStatus} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-[#F7F9F7] dark:bg-[#0E1C16] rounded-xl p-4">
              <div>
                <div className="text-[#607368] dark:text-[#9CB3A6]">Expéditeur</div>
                <div className="font-bold text-sm text-[#123D2B] dark:text-white mt-0.5">{detailTx.senderName}</div>
                <div className="font-mono mt-0.5">{detailTx.senderPhone}</div>
                <div className="mt-1 font-semibold">{detailTx.sourceOperatorName} ({detailTx.sourceCountry})</div>
              </div>
              <div>
                <div className="text-[#607368] dark:text-[#9CB3A6]">Bénéficiaire</div>
                <div className="font-bold text-sm text-[#123D2B] dark:text-white mt-0.5">{detailTx.recipientName}</div>
                <div className="font-mono mt-0.5">{detailTx.recipientPhone}</div>
                <div className="mt-1 font-semibold">{detailTx.destOperatorName} ({detailTx.destCountry})</div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl border border-[#DCE5DF] dark:border-[#1E362B]">
                <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">Montant</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">{formatFcfa(detailTx.amount)}</div>
              </div>
              <div className="p-3 rounded-xl border border-[#DCE5DF] dark:border-[#1E362B]">
                <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">Frais</div>
                <div className="font-mono font-bold text-sm tabular-nums mt-0.5">{formatFcfa(detailTx.fee)}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#ECF6F0] dark:bg-[#163024]">
                <div className="text-[11px] text-[#16834B] dark:text-[#6EE7A0]">Total</div>
                <div className="font-mono font-extrabold text-sm tabular-nums mt-0.5 text-[#123D2B] dark:text-white">
                  {formatFcfa(detailTx.totalToPay)}
                </div>
              </div>
            </div>

            {/* Immutable status history */}
            <div>
              <h4 className="font-display font-bold text-sm text-[#123D2B] dark:text-white mb-2.5">
                Historique des statuts
              </h4>
              {loadingHist ? (
                <div className="text-xs text-[#607368]">Chargement de l’historique...</div>
              ) : historyEvents.length === 0 ? (
                <div className="text-xs text-[#607368]">Aucun événement supplémentaire.</div>
              ) : (
                <div className="space-y-2 border-l-2 border-[#DCE5DF] dark:border-[#244134] pl-3.5">
                  {historyEvents.map((ev, i) => (
                    <div key={ev.id || i} className="text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#123D2B] dark:text-white">
                          {ev.oldStatus} → {ev.newStatus}
                        </span>
                        <span className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#4B5B52] dark:text-[#A9BEB2] mt-0.5">{ev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[#DCE5DF] dark:border-[#1E362B]">
              {detailTx.status === 'EN_ATTENTE' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTransaction(detailTx);
                    setDetailTx(null);
                    navigate('payment');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-bold cursor-pointer"
                >
                  Finaliser le paiement
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleDownload(detailTx, 'REQUEST_CONFIRMATION')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE5DF] dark:border-[#244134] text-xs font-semibold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                PDF Demande
              </button>

              {detailTx.paymentStatus === 'CONFIRME' && (
                <button
                  type="button"
                  onClick={() => handleDownload(detailTx, 'PAYMENT_CONFIRMATION')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#16834B] text-[#16834B] text-xs font-semibold hover:bg-[#ECF6F0] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  PDF Paiement
                </button>
              )}

              {detailTx.status === 'TERMINEE' && (
                <button
                  type="button"
                  onClick={() => handleDownload(detailTx, 'TRANSFER_COMPLETED')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Reçu officiel PDF
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function TransactionTable({
  rows,
  onSelect,
  onPay,
}: {
  rows: TransferTransaction[];
  onSelect: (tx: TransferTransaction) => void;
  onPay: (tx: TransferTransaction) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-xs text-[#607368] dark:text-[#9CB3A6]">
            <th className="py-2.5 pr-3 font-semibold">Référence</th>
            <th className="py-2.5 px-3 font-semibold">Corridor</th>
            <th className="py-2.5 px-3 font-semibold">Bénéficiaire</th>
            <th className="py-2.5 px-3 font-semibold text-right">Montant</th>
            <th className="py-2.5 px-3 font-semibold">Statut</th>
            <th className="py-2.5 pl-3 font-semibold text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1A3026]">
          {rows.map((tx) => (
            <tr key={tx.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#162B22]">
              <td className="py-3 pr-3 font-mono text-xs font-bold text-[#123D2B] dark:text-white whitespace-nowrap">
                {tx.reference}
              </td>
              <td className="py-3 px-3 text-xs whitespace-nowrap">
                {tx.sourceCountry} → {tx.destCountry}
              </td>
              <td className="py-3 px-3 text-xs whitespace-nowrap">{tx.recipientName}</td>
              <td className="py-3 px-3 text-xs font-mono font-bold text-right tabular-nums whitespace-nowrap">
                {formatFcfa(tx.amount)}
              </td>
              <td className="py-3 px-3">
                <TxStatusBadge status={tx.status} />
              </td>
              <td className="py-3 pl-3 text-right whitespace-nowrap">
                <div className="inline-flex items-center gap-2">
                  {tx.status === 'EN_ATTENTE' && (
                    <button
                      type="button"
                      onClick={() => onPay(tx)}
                      className="text-xs font-bold text-[#F28C28] hover:underline cursor-pointer"
                    >
                      Payer
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(tx)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Voir
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
