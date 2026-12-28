import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  Headphones,
  MapPin,
  Search,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { OperatorMark } from '../components/common/OperatorMark';
import { TxStatusBadge } from '../components/common/StatusBadge';
import { useCoriapay } from '../context/CoriapayContext';
import { formatDateTime, formatFcfa } from '../utils/format';

export function DashboardPage() {
  const {
    navigate,
    profile,
    firebaseUser,
    countries,
    operators,
    transactions,
    notifications,
    setSelectedTransaction,
    pushToast,
  } = useCoriapay();

  const [trackRef, setTrackRef] = useState('');

  const firstName =
    profile?.firstName ||
    firebaseUser?.displayName?.split(/\s+/)[0] ||
    'Utilisateur';

  const stats = useMemo(() => {
    const total = transactions.length;
    const inProgress = transactions.filter((t) =>
      ['EN_ATTENTE', 'EN_VERIFICATION', 'EN_TRAITEMENT'].includes(t.status)
    ).length;
    const completed = transactions.filter((t) => t.status === 'TERMINEE').length;
    const latest = transactions[0] || null;
    return { total, inProgress, completed, latest };
  }, [transactions]);

  const activeCountries = useMemo(
    () => countries.filter((c) => c.active),
    [countries]
  );

  const handleTrackSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = trackRef.trim().toUpperCase();
    if (!q) return;
    const found = transactions.find((tx) => tx.reference.toUpperCase() === q);
    if (found) {
      setSelectedTransaction(found);
      navigate('transactions');
    } else {
      pushToast('info', `Aucune transaction trouvée avec la référence ${q}.`);
    }
  };

  return (
    <AppShell
      title="Tableau de bord"
      subtitle="Vue d’ensemble de votre activité CORIAPAY"
    >
      <div className="space-y-6">
        {/* Hero Welcome Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-4 flex flex-col justify-center">
            <h2 className="font-display font-extrabold text-3xl sm:text-4xl text-[#123D2B] dark:text-white leading-tight">
              Bonjour,
              <br />
              {firstName} !
            </h2>
            <p className="text-sm text-[#4B5B52] dark:text-[#A9BEB2] mt-2.5 leading-relaxed">
              Bienvenue dans votre espace CORIAPAY. Retrouvez ici toutes vos activités de transfert et le suivi de vos demandes.
            </p>
          </div>

          <div className="lg:col-span-8 rounded-2xl bg-gradient-to-br from-[#0F3525] via-[#123D2B] to-[#16834B] text-white p-6 sm:p-7 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="relative z-10 space-y-3.5 max-w-md">
              <div className="text-[11px] font-bold tracking-wider uppercase text-[#FFD166]">
                Transferts simplifiés
              </div>
              <h3 className="font-display font-extrabold text-2xl sm:text-3xl leading-tight">
                Besoin d’envoyer de l’argent ?
              </h3>
              <p className="text-sm text-[#D1E5D8] leading-relaxed">
                Effectuez votre demande de transfert vers un autre pays africain en quelques étapes simples et vérifiées.
              </p>
              <button
                type="button"
                onClick={() => navigate('new-transfer')}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors shadow-md cursor-pointer"
              >
                Effectuer un transfert
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="hidden sm:flex items-center justify-center relative z-10 shrink-0">
              <div className="w-36 h-48 md:w-40 md:h-52 rounded-2xl overflow-hidden border-2 border-white/25 shadow-xl bg-[#0F3525]">
                <img
                  src="/assets/characters/dashboard_woman.jpg"
                  alt="Utilisatrice CORIAPAY"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 4 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            {
              label: 'Total des transferts',
              value: String(stats.total),
              sub: 'Tous pays confondus',
              icon: <ArrowLeftRight className="w-5 h-5 text-[#16834B]" />,
              iconBg: 'bg-[#E6F4EC] dark:bg-[#193A2B]',
            },
            {
              label: 'Transferts en cours',
              value: String(stats.inProgress),
              sub: 'En attente de traitement',
              icon: <Clock className="w-5 h-5 text-[#F28C28]" />,
              iconBg: 'bg-[#FFF3E6] dark:bg-[#3A2814]',
            },
            {
              label: 'Transferts terminés',
              value: String(stats.completed),
              sub: 'Transactions exécutées',
              icon: <CheckCircle2 className="w-5 h-5 text-[#16834B]" />,
              iconBg: 'bg-[#E6F4EC] dark:bg-[#193A2B]',
            },
            {
              label: 'Dernier transfert',
              value: stats.latest ? formatFcfa(stats.latest.amount) : 'Aucun',
              sub: stats.latest
                ? `${stats.latest.reference} · ${stats.latest.destCountry}`
                : 'Vous n’avez pas encore de transfert',
              icon: <FileText className="w-5 h-5 text-[#123D2B] dark:text-[#6EE7A0]" />,
              iconBg: 'bg-[#EDF2EF] dark:bg-[#1A3327]',
            },
          ].map((kpi, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 flex items-start gap-3.5"
            >
              <div className={`w-11 h-11 rounded-full ${kpi.iconBg} flex items-center justify-center shrink-0`}>
                {kpi.icon}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#607368] dark:text-[#9CB3A6]">
                  {kpi.label}
                </div>
                <div className="font-display font-extrabold text-2xl text-[#123D2B] dark:text-white tabular-nums mt-0.5 truncate">
                  {kpi.value}
                </div>
                <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6] mt-0.5 truncate">
                  {kpi.sub}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Recent Transactions + Track Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <h3 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                Mes dernières transactions
              </h3>
              <button
                type="button"
                onClick={() => navigate('transactions')}
                className="text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline whitespace-nowrap cursor-pointer"
              >
                Tout voir →
              </button>
            </div>

            {transactions.length === 0 ? (
              <div className="py-10 text-center">
                <div className="w-16 h-16 rounded-full bg-[#EDF5F0] dark:bg-[#183326] text-[#16834B] flex items-center justify-center mx-auto mb-3">
                  <FileText className="w-7 h-7" />
                </div>
                <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Aucune transaction pour le moment
                </div>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1 mb-4">
                  Vos prochains transferts apparaîtront ici dès leur création.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('new-transfer')}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#16834B] text-[#16834B] dark:text-[#52D187] text-xs font-bold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] transition-colors cursor-pointer"
                >
                  Créer une demande
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-xs text-[#607368] dark:text-[#9CB3A6]">
                      <th className="py-2.5 pr-3 font-semibold">Référence</th>
                      <th className="py-2.5 px-3 font-semibold">Corridor</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Montant</th>
                      <th className="py-2.5 px-3 font-semibold">Statut</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1A3026]">
                    {transactions.slice(0, 5).map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#F7FAF8] dark:hover:bg-[#162B22]">
                        <td className="py-3 pr-3 font-mono text-xs font-semibold text-[#123D2B] dark:text-white whitespace-nowrap">
                          {tx.reference}
                        </td>
                        <td className="py-3 px-3 text-xs whitespace-nowrap">
                          {tx.sourceCountry} → {tx.destCountry}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-right tabular-nums whitespace-nowrap">
                          {formatFcfa(tx.amount)}
                        </td>
                        <td className="py-3 px-3">
                          <TxStatusBadge status={tx.status} />
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedTransaction(tx);
                              navigate(tx.status === 'EN_ATTENTE' ? 'payment' : 'transactions');
                            }}
                            className="text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline whitespace-nowrap cursor-pointer"
                          >
                            {tx.status === 'EN_ATTENTE' ? 'Payer' : 'Détails'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Track transfer */}
          <div className="lg:col-span-4 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3 mb-2">
                <h3 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                  Suivre un transfert
                </h3>
                <span className="w-9 h-9 rounded-full bg-[#E6F4EC] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </span>
              </div>
              <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mb-4 leading-relaxed">
                Entrez votre référence CORIAPAY pour consulter l’état d’avancement de votre transfert.
              </p>

              <form onSubmit={handleTrackSearch} className="space-y-3">
                <input
                  type="text"
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  placeholder="Ex : COR-2026-XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[#16834B]/40"
                />
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#123D2B] text-white text-sm font-semibold hover:bg-[#16834B] transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  Rechercher
                </button>
              </form>
            </div>
            <p className="text-[11px] text-[#607368] dark:text-[#9CB3A6] mt-4">
              Vous retrouverez cette référence sur votre confirmation de demande et dans vos notifications.
            </p>
          </div>
        </div>

        {/* Available Destinations */}
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
              Nos destinations disponibles
            </h3>
            <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
              Envoyez de l’argent vers les pays partenaires disponibles sur CORIAPAY.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeCountries.map((country) => {
              const ops = operators.filter((o) => o.countryCode === country.code && o.active);
              return (
                <div
                  key={country.code}
                  className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B]"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="text-xl">{country.flag}</span>
                      <span className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                        {country.name}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#16834B] dark:text-[#52D187]">
                      Disponible
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {ops.map((op) => (
                      <OperatorMark key={op.id} operator={op} size="sm" />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Activities & Support */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Bell className="w-5 h-5 text-[#16834B]" />
                <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Activités récentes
                </h3>
              </div>
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="text-xs font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
              >
                Toutes les notifications →
              </button>
            </div>
            {notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#607368] dark:text-[#9CB3A6]">
                Aucune activité récente. Vos notifications et mises à jour s’afficheront ici.
              </div>
            ) : (
              <div className="divide-y divide-[#EDF2EF] dark:divide-[#1A3026]">
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-3 flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-[#123D2B] dark:text-white">{n.title}</div>
                      <p className="text-xs text-[#4B5B52] dark:text-[#A9BEB2] mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-[11px] text-[#607368] dark:text-[#9CB3A6] whitespace-nowrap shrink-0">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#123D2B] to-[#16834B] text-white p-6 flex flex-col justify-between">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Headphones className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-display font-bold text-xl">Besoin d’aide ?</h3>
                <p className="text-xs text-[#D5E9DC] mt-1 leading-relaxed">
                  Notre équipe est disponible pour vous accompagner dans vos transferts, paiements ou réclamations.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('support')}
              className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white text-[#123D2B] text-sm font-bold hover:bg-[#ECF6F0] transition-colors cursor-pointer"
            >
              Contacter l’assistance
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
