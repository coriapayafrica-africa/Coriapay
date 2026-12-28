import React, { useState } from 'react';
import {
  Bell,
  Check,
  Eye,
  Globe,
  Lock,
  Mail,
  Moon,
  Monitor,
  Shield,
  Sun,
  UserCog,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { useCoriapay } from '../context/CoriapayContext';
import type { AppLanguage, AppTheme } from '../types/coriapay';

type SettingsSection =
  | 'appearance'
  | 'language'
  | 'notifications'
  | 'security'
  | 'privacy'
  | 'communications'
  | 'account';

export function SettingsPage() {
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    firebaseUser,
    requestPasswordReset,
    updateUserProfile,
    pushToast,
    t,
  } = useCoriapay();

  const [section, setSection] = useState<SettingsSection>('appearance');
  const [inApp, setInApp] = useState(true);
  const [pushNotif, setPushNotif] = useState(true);
  const [emailNotif, setEmailNotif] = useState(true);
  const [transferAlerts, setTransferAlerts] = useState(true);
  const [paymentAlerts, setPaymentAlerts] = useState(true);
  const [marketing, setMarketing] = useState(false);
  const [inactivityTimeout, setInactivityTimeout] = useState('15');
  const [saving, setSaving] = useState(false);

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await updateUserProfile({ theme, language });
    } catch {
      pushToast('success', 'Préférences enregistrées localement.');
    } finally {
      setSaving(false);
    }
  };

  const nav: Array<{ id: SettingsSection; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: t('settings.appearance'), icon: <Sun className="w-4 h-4" /> },
    { id: 'language', label: t('settings.language'), icon: <Globe className="w-4 h-4" /> },
    { id: 'notifications', label: t('settings.notifications'), icon: <Bell className="w-4 h-4" /> },
    { id: 'security', label: t('settings.security'), icon: <Shield className="w-4 h-4" /> },
    { id: 'privacy', label: t('settings.privacy'), icon: <Eye className="w-4 h-4" /> },
    { id: 'communications', label: t('settings.communications'), icon: <Mail className="w-4 h-4" /> },
    { id: 'account', label: t('settings.account'), icon: <UserCog className="w-4 h-4" /> },
  ];

  const themeCards: Array<{ id: AppTheme; title: string; desc: string; icon: React.ReactNode; preview: string }> = [
    {
      id: 'light',
      title: 'Mode clair',
      desc: 'Thème lumineux et aéré',
      icon: <Sun className="w-4 h-4" />,
      preview: 'bg-gradient-to-br from-white via-[#F4FAF6] to-[#DCEFE3]',
    },
    {
      id: 'dark',
      title: 'Mode sombre',
      desc: 'Idéal en faible luminosité',
      icon: <Moon className="w-4 h-4" />,
      preview: 'bg-gradient-to-br from-[#0B1611] via-[#12221B] to-[#123D2B]',
    },
    {
      id: 'system',
      title: 'Mode automatique',
      desc: 'S’adapte à votre appareil',
      icon: <Monitor className="w-4 h-4" />,
      preview: 'bg-gradient-to-tr from-[#DCE5DF] via-white to-[#123D2B]',
    },
  ];

  const langCards: Array<{ id: AppLanguage; title: string; desc: string; flag: string }> = [
    { id: 'fr', title: 'Français', desc: 'Langue par défaut', flag: '🇫🇷' },
    { id: 'en', title: 'Anglais', desc: 'English', flag: '🇬🇧' },
  ];

  return (
    <AppShell title={t('settings.title')} subtitle={t('settings.subtitle')}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Settings Sub-nav */}
        <div className="lg:col-span-3 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-2 space-y-1">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSection(item.id);
                const el = document.getElementById(`settings-${item.id}`);
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                section === item.id
                  ? 'bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] dark:text-[#6EE7A0]'
                  : 'text-[#4B5B52] dark:text-[#A9BEB2] hover:bg-[#F4F8F5] dark:hover:bg-[#162B22]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Right Content */}
        <div className="lg:col-span-9 space-y-5">
          {/* Appearance */}
          <div
            id="settings-appearance"
            className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center">
                <Sun className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  {t('settings.appearance')}
                </h2>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Choisissez le thème d’affichage de votre application.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {themeCards.map((card) => {
                const selected = theme === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setTheme(card.id)}
                    className={`rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#16834B] bg-[#F4FAF6] dark:bg-[#163024]'
                        : 'border-[#DCE5DF] dark:border-[#244134] hover:border-[#16834B]/50'
                    }`}
                  >
                    <div className={`h-20 rounded-xl ${card.preview} border border-[#DCE5DF]/60 dark:border-white/10 mb-3`} />
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#123D2B] dark:text-white">
                          {card.title}
                        </div>
                        <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                          {card.desc}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#16834B] text-white'
                            : 'border border-[#CED9D2] dark:border-[#2A4A3B]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Language */}
          <div
            id="settings-language"
            className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center">
                <Globe className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  {t('settings.language')}
                </h2>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Sélectionnez la langue d’affichage de l’application.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {langCards.map((card) => {
                const selected = language === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setLanguage(card.id)}
                    className={`rounded-xl border p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#16834B] bg-[#F4FAF6] dark:bg-[#163024]'
                        : 'border-[#DCE5DF] dark:border-[#244134] hover:border-[#16834B]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{card.flag}</span>
                      <div className="text-left">
                        <div className="text-sm font-bold text-[#123D2B] dark:text-white">
                          {card.title}
                        </div>
                        <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                          {card.desc}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#16834B] text-white'
                          : 'border border-[#CED9D2] dark:border-[#2A4A3B]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notifications */}
          <div
            id="settings-notifications"
            className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-3"
          >
            <div className="flex items-center gap-3 mb-2">
              <span className="w-9 h-9 rounded-full bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center">
                <Bell className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  {t('settings.notifications')}
                </h2>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Gérez les alertes que vous recevez de CORIAPAY.
                </p>
              </div>
            </div>

            {[
              { title: 'Notifications dans l’application', desc: 'Recevez des mises à jour directement dans CORIAPAY.', checked: inApp, onChange: setInApp },
              { title: 'Notifications push', desc: 'Recevez des alertes sur votre appareil.', checked: pushNotif, onChange: setPushNotif },
              { title: 'Notifications par e-mail', desc: 'Recevez vos confirmations et suivis par e-mail.', checked: emailNotif, onChange: setEmailNotif },
              { title: 'Alertes de transfert', desc: 'Soyez prévenu à chaque changement de statut.', checked: transferAlerts, onChange: setTransferAlerts },
              { title: 'Alertes de paiement', desc: 'Confirmation ou rejet de vos déclarations.', checked: paymentAlerts, onChange: setPaymentAlerts },
              { title: 'Alertes de sécurité', desc: 'Notifications essentielles à la protection du compte.', checked: true, locked: true, onChange: () => undefined },
              { title: 'Informations commerciales', desc: 'Nouveaux pays et actualités (facultatif).', checked: marketing, onChange: setMarketing },
            ].map((row, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-4 py-2.5 border-b border-[#EDF2EF] dark:border-[#1E362B] last:border-0"
              >
                <div>
                  <div className="text-sm font-semibold text-[#123D2B] dark:text-white flex items-center gap-1.5">
                    {row.title}
                    {row.locked && <Lock className="w-3.5 h-3.5 text-[#607368]" />}
                  </div>
                  <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">{row.desc}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={row.checked}
                  disabled={row.locked}
                  onClick={() => row.onChange(!row.checked)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer disabled:opacity-70 ${
                    row.checked ? 'bg-[#16834B]' : 'bg-[#CED9D2] dark:bg-[#244134]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                      row.checked ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>

          {/* Security */}
          <div
            id="settings-security"
            className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] flex items-center justify-center">
                <Shield className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  {t('settings.security')}
                </h2>
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Protégez l’accès à votre compte.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-[#EDF2EF] dark:border-[#1E362B]">
              <div>
                <div className="text-sm font-semibold text-[#123D2B] dark:text-white">
                  Modifier mon mot de passe
                </div>
                <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Envoyez un lien de réinitialisation sécurisé à votre adresse e-mail.
                </div>
              </div>
              <button
                type="button"
                onClick={() => firebaseUser?.email && requestPasswordReset(firebaseUser.email)}
                className="px-4 py-2 rounded-xl bg-[#ECF6F0] dark:bg-[#193A2B] text-[#16834B] dark:text-[#6EE7A0] text-xs font-bold cursor-pointer"
              >
                Modifier
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#123D2B] dark:text-white">
                  Déconnexion automatique après inactivité
                </div>
                <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Durée recommandée pour sécuriser vos opérations.
                </div>
              </div>
              <select
                value={inactivityTimeout}
                onChange={(e) => setInactivityTimeout(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs font-semibold"
              >
                <option value="5">5 minutes</option>
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">60 minutes</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAll}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#F28C28] text-white font-display font-bold text-sm hover:bg-[#DC7B1E] transition-colors shadow-md cursor-pointer disabled:opacity-60"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Enregistrement...' : t('settings.saveBtn')}
            </button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
