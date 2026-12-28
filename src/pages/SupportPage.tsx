import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CreditCard,
  Headphones,
  HelpCircle,
  Mail,
  MessageSquare,
  Send,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { TicketStatusBadge } from '../components/common/StatusBadge';
import { useCoriapay } from '../context/CoriapayContext';
import { createSupportTicket, fetchUserTickets } from '../services/coriapayApi';
import type { SupportTicket, TicketCategory } from '../types/coriapay';
import { formatDateTime } from '../utils/format';

const FAQ_ITEMS = [
  {
    q: 'Une demande de transfert vaut-elle paiement immédiat ?',
    a: 'Non. La création d’une demande génère une référence unique COR-2026-XXXXXXXX. Le transfert ne passe en traitement qu’après déclaration puis vérification réelle de votre paiement.',
  },
  {
    q: 'Comment sont calculés les frais de transfert ?',
    a: 'Tous les frais sont calculés côté serveur en entiers FCFA à partir des grilles tarifaires actives configurées sur la plateforme (frais fixes, pourcentage, minimum et maximum).',
  },
  {
    q: 'Dois-je communiquer mon code PIN ou mon OTP ?',
    a: 'Jamais. CORIAPAY ne vous demandera jamais votre code PIN, votre mot de passe Mobile Money ni votre code OTP.',
  },
  {
    q: 'Comment suivre une réclamation ou un remboursement ?',
    a: 'Ouvrez un ticket de catégorie « Réclamation ou litige » en associant votre référence de transaction. Chaque échange et remboursement est journalisé et consultable dans « Mes demandes ».',
  },
];

export function SupportPage() {
  const { profile, firebaseUser, transactions, pushToast } = useCoriapay();
  const [tab, setTab] = useState<'contact' | 'requests' | 'faq'>('contact');
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(false);

  const [category, setCategory] = useState<TicketCategory | null>(null);
  const [subject, setSubject] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const list = await fetchUserTickets(firebaseUser.uid);
      setTickets(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTickets();
  }, [firebaseUser]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !category) return;
    if (!subject.trim() || !description.trim()) {
      pushToast('error', 'Veuillez remplir l’objet et la description.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await createSupportTicket({
        user: profile,
        category,
        subject,
        description,
        transactionRef: transactionRef || undefined,
      });
      pushToast('success', `Demande créée (${created.reference}).`);
      setCategory(null);
      setSubject('');
      setTransactionRef('');
      setDescription('');
      await loadTickets();
      setTab('requests');
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors de la création de la demande.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const categories: Array<{
    id: TicketCategory;
    title: string;
    desc: string;
    icon: React.ReactNode;
    bg: string;
  }> = [
    {
      id: 'TRANSFERT',
      title: 'Problème de transfert',
      desc: 'Aide sur l’envoi, la réception ou le suivi d’un transfert.',
      icon: <ArrowLeftRight className="w-6 h-6 text-[#F28C28]" />,
      bg: 'bg-[#FFF3E6] dark:bg-[#3A2814]',
    },
    {
      id: 'PAIEMENT',
      title: 'Problème de paiement',
      desc: 'Difficulté pour payer, paiement bloqué ou remboursement.',
      icon: <CreditCard className="w-6 h-6 text-[#16834B]" />,
      bg: 'bg-[#E6F4EC] dark:bg-[#193A2B]',
    },
    {
      id: 'GENERAL',
      title: 'Assistance générale',
      desc: 'Questions sur votre compte, vos limites ou nos services.',
      icon: <Headphones className="w-6 h-6 text-[#123D2B] dark:text-[#6EE7A0]" />,
      bg: 'bg-[#EDF2EF] dark:bg-[#1A3327]',
    },
    {
      id: 'RECLAMATION',
      title: 'Réclamation ou litige',
      desc: 'Signaler un problème ou contester une opération.',
      icon: <AlertTriangle className="w-6 h-6 text-[#F28C28]" />,
      bg: 'bg-[#FFF3E6] dark:bg-[#3A2814]',
    },
  ];

  return (
    <AppShell
      title="Centre d’assistance CORIAPAY"
      subtitle="Notre équipe est à votre écoute pour vous accompagner dans vos opérations"
    >
      <div className="space-y-6">
        {/* Top segmented tabs */}
        <div className="inline-flex flex-wrap bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-1.5 gap-1">
          {[
            { id: 'contact' as const, label: 'Contacter l’assistance', icon: <Headphones className="w-4 h-4" /> },
            { id: 'requests' as const, label: `Mes demandes (${tickets.length})`, icon: <MessageSquare className="w-4 h-4" /> },
            { id: 'faq' as const, label: 'Questions fréquentes', icon: <HelpCircle className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#123D2B] text-white'
                  : 'text-[#4B5B52] dark:text-[#A9BEB2] hover:bg-[#ECF6F0] dark:hover:bg-[#183326]'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'contact' && (
          <div className="space-y-5">
            {/* Hero banner */}
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
              <div className="w-24 h-24 rounded-full overflow-hidden bg-[#ECF6F0] border-2 border-[#DCE5DF] dark:border-[#244134] shadow-sm flex items-center justify-center shrink-0">
                <img
                  src="/assets/characters/support_headset.jpg"
                  alt="Centre d'assistance CORIAPAY"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#123D2B] dark:text-white">
                  Comment pouvons-nous vous aider ?
                </h2>
                <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mt-1.5 max-w-xl">
                  Une question sur votre compte, un paiement ou un transfert ? Sélectionnez une catégorie ci-dessous pour ouvrir une demande traçable.
                </p>
              </div>
            </div>

            {/* 4 Category Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {categories.map((cat) => (
                <div
                  key={cat.id}
                  className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 flex flex-col justify-between text-center"
                >
                  <div>
                    <div className={`w-14 h-14 rounded-2xl ${cat.bg} flex items-center justify-center mx-auto mb-3`}>
                      {cat.icon}
                    </div>
                    <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                      {cat.title}
                    </h3>
                    <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1.5 leading-relaxed">
                      {cat.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`mt-4 inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      category === cat.id
                        ? 'bg-[#123D2B] text-white border-[#123D2B]'
                        : 'border-[#DCE5DF] dark:border-[#244134] text-[#123D2B] dark:text-white hover:border-[#F28C28] hover:text-[#F28C28]'
                    }`}
                  >
                    Contacter
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Ticket Form */}
            {category && (
              <form
                onSubmit={handleSubmit}
                className="bg-white dark:bg-[#12221B] border border-[#16834B]/40 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                    Nouvelle demande : {categories.find((c) => c.id === category)?.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCategory(null)}
                    className="text-xs font-semibold text-[#607368] hover:underline cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Objet *</label>
                    <input
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Résumez votre demande"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Transaction associée (optionnel)
                    </label>
                    <select
                      value={transactionRef}
                      onChange={(e) => setTransactionRef(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                    >
                      <option value="">Aucune transaction sélectionnée</option>
                      {transactions.map((t) => (
                        <option key={t.id} value={t.reference}>
                          {t.reference} — {t.amount.toLocaleString('fr-FR')} FCFA
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Description détaillée *</label>
                  <textarea
                    required
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Décrivez précisément la situation (ne saisissez jamais votre code PIN ou OTP)."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-bold hover:bg-[#DC7B1E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Envoi...' : 'Envoyer ma demande'}
                </button>
              </form>
            )}
          </div>
        )}

        {tab === 'requests' && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6">
            <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white mb-4">
              Mes demandes d’assistance
            </h2>
            {loading ? (
              <p className="text-xs text-[#607368]">Chargement...</p>
            ) : tickets.length === 0 ? (
              <div className="py-10 text-center">
                <Mail className="w-10 h-10 text-[#16834B]/60 mx-auto mb-3" />
                <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Vous n’avez pas encore envoyé de demande d’assistance.
                </div>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1 mb-4">
                  Lorsque vous contacterez notre assistance, vos demandes apparaîtront ici.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('contact')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer"
                >
                  Contacter l’assistance
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs font-bold text-[#16834B] mr-2">
                          {t.reference}
                        </span>
                        <span className="font-bold text-sm text-[#123D2B] dark:text-white">
                          {t.subject}
                        </span>
                      </div>
                      <TicketStatusBadge status={t.status} />
                    </div>
                    <p className="text-xs text-[#4B5B52] dark:text-[#A9BEB2]">{t.description}</p>
                    <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                      {t.category}
                      {t.transactionRef ? ` · Transaction ${t.transactionRef}` : ''} · {formatDateTime(t.createdAt)}
                    </div>
                    {t.lastReply && (
                      <div className="mt-2 p-3 rounded-xl bg-[#ECF6F0] dark:bg-[#163024] border border-[#BDE0CC] dark:border-[#26523E] text-xs">
                        <div className="font-bold text-[#123D2B] dark:text-[#6EE7A0] mb-0.5">
                          Réponse de l’équipe CORIAPAY
                        </div>
                        <p className="text-[#202B25] dark:text-[#E1ECE6]">{t.lastReply}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'faq' && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
              Questions fréquentes
            </h2>
            <div className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
              {FAQ_ITEMS.map((item, i) => (
                <div key={i} className="py-4 first:pt-0 last:pb-0">
                  <h3 className="font-display font-bold text-sm text-[#123D2B] dark:text-white mb-1">
                    {item.q}
                  </h3>
                  <p className="text-xs text-[#4B5B52] dark:text-[#A9BEB2] leading-relaxed">
                    {item.a}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
