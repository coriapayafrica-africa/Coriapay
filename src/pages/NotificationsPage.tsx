import React from 'react';
import { Bell, CheckCircle2, CreditCard, Shield, Headphones, ArrowLeftRight } from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { useCoriapay } from '../context/CoriapayContext';
import { markNotificationRead } from '../services/coriapayApi';
import { formatDateTime } from '../utils/format';

export function NotificationsPage() {
  const { notifications, reloadUserData, navigate, transactions, setSelectedTransaction } = useCoriapay();

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    await reloadUserData();
  };

  const iconFor = (type: string) => {
    switch (type) {
      case 'TRANSFERT':
        return <ArrowLeftRight className="w-4 h-4 text-[#16834B]" />;
      case 'PAIEMENT':
        return <CreditCard className="w-4 h-4 text-[#F28C28]" />;
      case 'SECURITE':
      case 'KYC':
        return <Shield className="w-4 h-4 text-[#123D2B] dark:text-[#6EE7A0]" />;
      case 'ASSISTANCE':
        return <Headphones className="w-4 h-4 text-[#16834B]" />;
      default:
        return <Bell className="w-4 h-4 text-[#16834B]" />;
    }
  };

  return (
    <AppShell
      title="Notifications"
      subtitle="Événements réels liés à vos demandes, paiements, vérifications et assistance"
    >
      <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6">
        {notifications.length === 0 ? (
          <div className="py-12 text-center">
            <Bell className="w-10 h-10 text-[#16834B]/50 mx-auto mb-3" />
            <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
              Aucune notification pour le moment
            </div>
            <p className="text-xs text-[#607368] dark:text-[#9CB3A6] mt-1">
              Les notifications sont générées uniquement à partir d’événements réels sur votre compte.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
            {notifications.map((item) => (
              <div
                key={item.id}
                className={`py-4 flex items-start justify-between gap-4 ${
                  item.read ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#ECF6F0] dark:bg-[#193A2B] flex items-center justify-center shrink-0 mt-0.5">
                    {iconFor(item.type)}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#123D2B] dark:text-white">
                        {item.title}
                      </span>
                      {!item.read && (
                        <span className="text-[10px] font-bold text-[#F28C28]">Nouveau</span>
                      )}
                    </div>
                    <p className="text-xs text-[#4B5B52] dark:text-[#A9BEB2] mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                      <span>{formatDateTime(item.createdAt)}</span>
                      {item.transactionRef && (
                        <button
                          type="button"
                          onClick={() => {
                            const found = transactions.find((t) => t.reference === item.transactionRef);
                            if (found) {
                              setSelectedTransaction(found);
                              navigate('transactions');
                            }
                          }}
                          className="font-mono font-semibold text-[#16834B] dark:text-[#52D187] hover:underline cursor-pointer"
                        >
                          {item.transactionRef}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!item.read && (
                  <button
                    type="button"
                    onClick={() => handleMarkRead(item.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE5DF] dark:border-[#244134] text-xs font-semibold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] whitespace-nowrap cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16834B]" />
                    Marquer lu
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
