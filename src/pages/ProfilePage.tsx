import React, { useEffect, useRef, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  ArrowRight,
  Bell,
  Eye,
  Lock,
  Mail,
  Phone,
  Settings,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import { AppShell } from '../components/common/AppShell';
import { KycStatusBadge } from '../components/common/StatusBadge';
import { useCoriapay } from '../context/CoriapayContext';
import {
  fetchUserKycSubmissions,
  submitKycDossier,
} from '../services/coriapayApi';
import type { KycSubmission } from '../types/coriapay';
import { formatDateTime, safeFileName, sanitizePhoneDigits } from '../utils/format';

type ProfileTab = 'info' | 'contacts' | 'security' | 'kyc' | 'notifs' | 'privacy' | 'account';

export function ProfilePage({ initialTab = 'info' }: { initialTab?: ProfileTab }) {
  const {
    navigate,
    profile,
    firebaseUser,
    countries,
    updateUserProfile,
    refreshProfile,
    requestPasswordReset,
    pushToast,
  } = useCoriapay();

  const [tab, setTab] = useState<ProfileTab>(initialTab);

  // Profile form state
  const [lastName, setLastName] = useState(profile?.lastName || '');
  const [firstName, setFirstName] = useState(profile?.firstName || '');
  const [birthDate, setBirthDate] = useState(profile?.birthDate || '');
  const [countryCode, setCountryCode] = useState(profile?.countryCode || 'BJ');
  const [city, setCity] = useState(profile?.city || '');
  const [phone, setPhone] = useState(sanitizePhoneDigits(profile?.phone || ''));
  const [savingProfile, setSavingProfile] = useState(false);

  // KYC form state
  const [kycHistory, setKycHistory] = useState<KycSubmission[]>([]);
  const [kycFullName, setKycFullName] = useState('');
  const [kycBirthDate, setKycBirthDate] = useState('');
  const [kycPhone, setKycPhone] = useState('');
  const [kycIdType, setKycIdType] = useState<KycSubmission['idType']>('CNI');
  const [kycIdNumber, setKycIdNumber] = useState('');
  const [kycDocName, setKycDocName] = useState('');
  const [submittingKyc, setSubmittingKyc] = useState(false);
  const kycFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (profile) {
      setLastName(profile.lastName || '');
      setFirstName(profile.firstName || '');
      setBirthDate(profile.birthDate || '');
      setCountryCode(profile.countryCode || 'BJ');
      setCity(profile.city || '');
      setPhone(sanitizePhoneDigits(profile.phone || ''));
      setKycFullName([profile.firstName, profile.lastName].filter(Boolean).join(' '));
      setKycBirthDate(profile.birthDate || '');
      setKycPhone(profile.phone || '');
    }
  }, [profile]);

  useEffect(() => {
    if (firebaseUser) {
      fetchUserKycSubmissions(firebaseUser.uid)
        .then(setKycHistory)
        .catch(() => setKycHistory([]));
    }
  }, [firebaseUser]);

  const selectedCountry = countries.find((c) => c.code === countryCode) || countries[0];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate,
        countryCode,
        city: city.trim(),
        phone: `${selectedCountry.dialCode} ${phone}`.trim(),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!firebaseUser) return;
    try {
      await sendEmailVerification(firebaseUser);
      pushToast('success', 'E-mail de vérification envoyé à votre boîte de réception.');
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Impossible d’envoyer l’e-mail de vérification.'
      );
    }
  };

  const handleKycSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!kycFullName.trim() || !kycIdNumber.trim() || !kycDocName) {
      pushToast('error', 'Veuillez compléter les champs et joindre votre justificatif.');
      return;
    }
    setSubmittingKyc(true);
    try {
      await submitKycDossier({
        userId: firebaseUser.uid,
        fullName: kycFullName,
        birthDate: kycBirthDate,
        phone: kycPhone,
        idType: kycIdType,
        idNumber: kycIdNumber,
        documentName: kycDocName,
      });
      await refreshProfile();
      const updated = await fetchUserKycSubmissions(firebaseUser.uid);
      setKycHistory(updated);
      setKycIdNumber('');
      setKycDocName('');
      pushToast('success', 'Dossier de vérification d’identité transmis pour examen.');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const tabs: Array<{ id: ProfileTab; label: string; icon: React.ReactNode }> = [
    { id: 'info', label: 'Informations personnelles', icon: <User className="w-4 h-4" /> },
    { id: 'contacts', label: 'Coordonnées', icon: <Phone className="w-4 h-4" /> },
    { id: 'security', label: 'Sécurité', icon: <Lock className="w-4 h-4" /> },
    { id: 'kyc', label: 'Vérification d’identité', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'notifs', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'privacy', label: 'Confidentialité', icon: <Eye className="w-4 h-4" /> },
    { id: 'account', label: 'Gestion du compte', icon: <Settings className="w-4 h-4" /> },
  ];

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);

  return (
    <AppShell
      title={tab === 'kyc' ? 'Vérification d’identité (KYC)' : 'Mon profil'}
      subtitle="Gérez vos informations personnelles et la sécurité de votre compte CORIAPAY"
    >
      <div className="space-y-5">
        {/* Top Horizontal Tabs */}
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-2 flex overflow-x-auto gap-1">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-[#ECF6F0] dark:bg-[#1A3B2B] text-[#16834B] dark:text-[#6EE7A0] border-b-2 border-[#F28C28]'
                  : 'text-[#4B5B52] dark:text-[#A9BEB2] hover:bg-[#F4F8F5] dark:hover:bg-[#162B22]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {tab === 'kyc' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form
              onSubmit={handleKycSubmit}
              className="lg:col-span-7 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE5DF] dark:border-[#1E362B]">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                    Soumettre mes documents d’identité
                  </h2>
                  <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                    Aucun compte n’est déclaré vérifié sans validation manuelle réelle.
                  </p>
                </div>
                <KycStatusBadge status={profile?.kycStatus || 'NON_VERIFIE'} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nom complet</label>
                  <input
                    type="text"
                    required
                    value={kycFullName}
                    onChange={(e) => setKycFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Date de naissance</label>
                  <input
                    type="date"
                    required
                    value={kycBirthDate}
                    onChange={(e) => setKycBirthDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Téléphone</label>
                  <input
                    type="tel"
                    required
                    value={kycPhone}
                    onChange={(e) => setKycPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Type de pièce</label>
                  <select
                    value={kycIdType}
                    onChange={(e) => setKycIdType(e.target.value as KycSubmission['idType'])}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  >
                    <option value="CNI">Carte Nationale d’Identité</option>
                    <option value="PASSEPORT">Passeport</option>
                    <option value="PERMIS">Permis de conduire</option>
                    <option value="CARTE_CONSULAIRE">Carte consulaire</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Numéro de la pièce</label>
                <input
                  type="text"
                  required
                  value={kycIdNumber}
                  onChange={(e) => setKycIdNumber(e.target.value)}
                  placeholder="Ex : BJ-123456789"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm"
                />
              </div>

              <div>
                <input
                  ref={kycFileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setKycDocName(safeFileName(f.name));
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => kycFileRef.current?.click()}
                  className="w-full p-5 rounded-xl border-2 border-dashed border-[#16834B]/60 bg-[#F4FAF6] dark:bg-[#13291F] text-center cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-[#16834B] mx-auto mb-1.5" />
                  <div className="text-sm font-bold text-[#123D2B] dark:text-white">
                    {kycDocName || 'Joindre la pièce justificative'}
                  </div>
                  <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6]">
                    PDF, JPG ou PNG · Données protégées et limitées au strict nécessaire
                  </div>
                </button>
              </div>

              <button
                type="submit"
                disabled={submittingKyc || profile?.kycStatus === 'VERIFIE'}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#16834B] text-white font-display font-bold text-sm hover:bg-[#123D2B] transition-colors disabled:opacity-55 cursor-pointer"
              >
                {submittingKyc ? 'Envoi en cours...' : 'Soumettre mon dossier KYC'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            <div className="lg:col-span-5 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Historique de mes dossiers
              </h3>
              {kycHistory.length === 0 ? (
                <p className="text-xs text-[#607368] dark:text-[#9CB3A6]">
                  Aucun dossier de vérification soumis pour le moment.
                </p>
              ) : (
                <div className="space-y-3">
                  {kycHistory.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{item.idType} · {item.idNumber}</span>
                        <KycStatusBadge status={item.status} />
                      </div>
                      <div className="text-[#607368] dark:text-[#9CB3A6]">
                        {item.documentName} · {formatDateTime(item.createdAt)}
                      </div>
                      {item.reviewComment && (
                        <div className="text-[#123D2B] dark:text-[#CBE0D3] pt-1">
                          Commentaire : {item.reviewComment}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Personal info form */}
            <form
              onSubmit={handleSaveProfile}
              className="lg:col-span-7 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-lg text-[#123D2B] dark:text-white">
                  Mes informations personnelles
                </h2>
                <span className="text-xs font-semibold text-[#16834B] dark:text-[#52D187]">
                  Compte actif
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nom</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Entrez votre nom"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Prénom</label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Entrez votre prénom"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Date de naissance</label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Pays de résidence</label>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                  >
                    {countries.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Ville de résidence</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex : Cotonou, Niamey"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-bold hover:bg-[#DC7B1E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? 'Enregistrement...' : 'Enregistrer les modifications'}
                </button>
                {tab === 'security' && firebaseUser?.email && (
                  <button
                    type="button"
                    onClick={() => requestPasswordReset(firebaseUser.email!)}
                    className="px-4 py-2.5 rounded-xl border border-[#16834B] text-[#16834B] text-sm font-semibold cursor-pointer"
                  >
                    Réinitialiser mon mot de passe
                  </button>
                )}
              </div>
            </form>

            {/* Right cards: Contacts & KYC CTA */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4">
                <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Mes coordonnées
                </h3>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Adresse e-mail</span>
                    <span className={isEmailVerified ? 'text-[#16834B] font-semibold' : 'text-[#F28C28] font-semibold'}>
                      {isEmailVerified ? 'Vérifié' : 'Non vérifié'}
                    </span>
                  </div>
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#F4F8F5] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#244134] text-sm flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#607368]" />
                    <span className="truncate">{firebaseUser?.email}</span>
                  </div>
                  {!isEmailVerified && (
                    <button
                      type="button"
                      onClick={handleVerifyEmail}
                      className="w-full py-2 rounded-xl border border-[#16834B] text-[#16834B] text-xs font-bold hover:bg-[#ECF6F0] cursor-pointer"
                    >
                      Vérifier mon adresse e-mail
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Numéro de téléphone</span>
                    <span className={profile?.phoneVerified ? 'text-[#16834B] font-semibold' : 'text-[#F28C28] font-semibold'}>
                      {profile?.phoneVerified ? 'Vérifié' : 'À confirmer'}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <span className="inline-flex items-center px-3 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F1F5F2] dark:bg-[#162B22] text-xs font-semibold">
                      {selectedCountry.flag} {selectedCountry.dialCode}
                    </span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(sanitizePhoneDigits(e.target.value))}
                      placeholder="97 12 34 56"
                      className="flex-1 px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-gradient-to-br from-[#ECF6F0] to-white dark:from-[#163024] dark:to-[#12221B] border border-[#BDE0CC] dark:border-[#26523E] rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                    Vérification de mon identité
                  </h3>
                  <KycStatusBadge status={profile?.kycStatus || 'NON_VERIFIE'} />
                </div>
                <p className="text-xs text-[#4B5B52] dark:text-[#BFD3C7] leading-relaxed">
                  La vérification d’identité renforce la sécurité de votre compte et permet l’accès aux plafonds supérieurs selon les exigences locales.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTab('kyc');
                    navigate('kyc');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#16834B] text-white text-xs font-bold hover:bg-[#123D2B] transition-colors cursor-pointer"
                >
                  Soumettre mes documents
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
