import React, { useState } from 'react';
import { Plus, Save, Wallet } from 'lucide-react';
import type {
  Country,
  MerchantAccount,
  Operator,
  PricingRule,
} from '../../types/coriapay';
import {
  adminSaveCountry,
  adminSaveMerchantAccount,
  adminSaveOperator,
  adminSavePricingRule,
} from '../../services/coriapayApi';
import { formatFcfa, formatPercentBps, makeSafeId } from '../../utils/format';
import { OperatorMark } from '../common/OperatorMark';

interface CommonProps {
  adminUid: string;
  adminEmail: string;
  onRefresh: () => Promise<void>;
  pushToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function CountriesPanel({
  countries,
  adminUid,
  adminEmail,
  onRefresh,
  pushToast,
}: CommonProps & { countries: Country[] }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [dialCode, setDialCode] = useState('+');
  const [currency, setCurrency] = useState('FCFA');
  const [flag, setFlag] = useState('🌍');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const upper = code.trim().toUpperCase();
    if (upper.length < 2 || !name.trim()) return;
    await adminSaveCountry(
      {
        id: upper,
        code: upper,
        name: name.trim(),
        dialCode: dialCode.trim(),
        currency: currency.trim() || 'FCFA',
        flag: flag.trim() || '🌍',
        active: false,
        isLaunchCountry: false,
        phoneLength: 8,
        minAmount: 1000,
        maxAmount: 2000000,
      },
      adminUid,
      adminEmail
    );
    setCode('');
    setName('');
    await onRefresh();
    pushToast('success', `Pays ${name.trim()} enregistré.`);
  };

  const toggleActive = async (c: Country) => {
    await adminSaveCountry({ ...c, active: !c.active }, adminUid, adminEmail);
    await onRefresh();
    pushToast('success', `${c.name} ${!c.active ? 'activé' : 'désactivé'}.`);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-semibold mb-1">Code ISO</label>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="GH" maxLength={3} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs uppercase" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold mb-1">Nom du pays</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ghana" required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold mb-1">Indicatif</label>
          <input value={dialCode} onChange={(e) => setDialCode(e.target.value)} placeholder="+233" required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs font-mono" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold mb-1">Devise / Drapeau</label>
          <div className="flex gap-1.5">
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-2/3 px-2 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs" />
            <input value={flag} onChange={(e) => setFlag(e.target.value)} className="w-1/3 px-2 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs text-center" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          Ajouter
        </button>
      </form>

      <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
              <th className="py-2 pr-3">Pays</th>
              <th className="py-2 px-3">Code</th>
              <th className="py-2 px-3">Indicatif</th>
              <th className="py-2 px-3">Devise</th>
              <th className="py-2 px-3">Statut</th>
              <th className="py-2 pl-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
            {countries.map((c) => (
              <tr key={c.code}>
                <td className="py-3 pr-3 font-bold">{c.flag} {c.name}</td>
                <td className="py-3 px-3 font-mono">{c.code}</td>
                <td className="py-3 px-3 font-mono">{c.dialCode}</td>
                <td className="py-3 px-3">{c.currency}</td>
                <td className="py-3 px-3">
                  <span className={c.active ? 'text-[#16834B] font-bold' : 'text-[#607368]'}>
                    {c.active ? 'Actif' : 'Désactivé / Expansion'}
                  </span>
                </td>
                <td className="py-3 pl-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive(c)}
                    className="px-3 py-1 rounded-lg border border-[#DCE5DF] dark:border-[#244134] font-semibold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] cursor-pointer"
                  >
                    {c.active ? 'Désactiver' : 'Activer'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function OperatorsPanel({
  countries,
  operators,
  adminUid,
  adminEmail,
  onRefresh,
  pushToast,
}: CommonProps & { countries: Country[]; operators: Operator[] }) {
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [countryCode, setCountryCode] = useState('BJ');
  const [color, setColor] = useState('#16834B');
  const [logoUrl, setLogoUrl] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = `${countryCode.toLowerCase()}_${name.trim().toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14)}`;
    await adminSaveOperator(
      {
        id,
        countryCode,
        name: name.trim(),
        shortCode: shortCode.trim() || name.trim().slice(0, 6),
        color,
        accentColor: '#FFFFFF',
        description: `Opérateur ${name.trim()} (${countryCode})`,
        ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}),
        apiConnected: false,
        active: true,
        canSend: true,
        canReceive: true,
      },
      adminUid,
      adminEmail
    );
    setName('');
    setShortCode('');
    setLogoUrl('');
    await onRefresh();
    pushToast('success', `Opérateur ${name.trim()} enregistré.`);
  };

  const toggleOp = async (op: Operator) => {
    await adminSaveOperator({ ...op, active: !op.active }, adminUid, adminEmail);
    await onRefresh();
    pushToast('success', `${op.name} ${!op.active ? 'activé' : 'désactivé'}.`);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleAdd}
        className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-[11px] font-semibold mb-1">Pays</label>
          <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs">
            {countries.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold mb-1">Nom de l’opérateur</label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : MTN Mobile Money" required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold mb-1">Sigle</label>
          <input value={shortCode} onChange={(e) => setShortCode(e.target.value)} placeholder="MTN" className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs" />
        </div>
        <div>
          <label className="block text-[11px] font-semibold mb-1">Couleur / Logo URL</label>
          <div className="flex gap-1.5">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-10 h-8 rounded cursor-pointer" />
            <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." className="flex-1 min-w-0 px-2 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] text-xs" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer">
          <Plus className="w-3.5 h-3.5" />
          Ajouter
        </button>
      </form>

      <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
              <th className="py-2 pr-3">Opérateur</th>
              <th className="py-2 px-3">Pays</th>
              <th className="py-2 px-3">Intégration API</th>
              <th className="py-2 px-3">Statut</th>
              <th className="py-2 pl-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
            {operators.map((op) => (
              <tr key={op.id}>
                <td className="py-3 pr-3 flex items-center gap-2.5">
                  <OperatorMark operator={op} size="sm" />
                  <span className="font-bold">{op.name}</span>
                </td>
                <td className="py-3 px-3 font-mono">{op.countryCode}</td>
                <td className="py-3 px-3 text-[#607368]">
                  {op.apiConnected ? 'API connectée' : 'Non connectée (validation manuelle)'}
                </td>
                <td className="py-3 px-3">
                  <span className={op.active ? 'text-[#16834B] font-bold' : 'text-[#607368]'}>
                    {op.active ? 'Actif' : 'Désactivé'}
                  </span>
                </td>
                <td className="py-3 pl-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleOp(op)}
                    className="px-3 py-1 rounded-lg border border-[#DCE5DF] dark:border-[#244134] font-semibold hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B] cursor-pointer"
                  >
                    {op.active ? 'Désactiver' : 'Activer'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function PricingPanel({
  countries,
  operators,
  pricingRules,
  adminUid,
  adminEmail,
  onRefresh,
  pushToast,
}: CommonProps & {
  countries: Country[];
  operators: Operator[];
  pricingRules: PricingRule[];
}) {
  const [sourceCountry, setSourceCountry] = useState('BJ');
  const [destCountry, setDestCountry] = useState('NE');
  const [sourceOperatorId, setSourceOperatorId] = useState('*');
  const [destOperatorId, setDestOperatorId] = useState('*');
  const [minAmount, setMinAmount] = useState('1000');
  const [maxAmount, setMaxAmount] = useState('500000');
  const [fixedFee, setFixedFee] = useState('0');
  const [percentFee, setPercentFee] = useState('2.5');
  const [minFee, setMinFee] = useState('0');
  const [maxFee, setMaxFee] = useState('25000');
  const [partnerCostPct, setPartnerCostPct] = useState('1.0');
  const [label, setLabel] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = makeSafeId('rule');
    const rule: PricingRule = {
      id,
      sourceCountry,
      destCountry,
      sourceOperatorId,
      destOperatorId,
      minAmount: parseInt(minAmount, 10) || 1000,
      maxAmount: parseInt(maxAmount, 10) || 500000,
      fixedFee: parseInt(fixedFee, 10) || 0,
      percentFeeBps: Math.round((parseFloat(percentFee) || 0) * 100),
      minFee: parseInt(minFee, 10) || 0,
      maxFee: parseInt(maxFee, 10) || 0,
      partnerCostBps: Math.round((parseFloat(partnerCostPct) || 0) * 100),
      partnerFixedCost: 0,
      active: true,
      label: label.trim() || `${sourceCountry} → ${destCountry} (${minAmount}-${maxAmount})`,
    };
    await adminSavePricingRule(rule, adminUid, adminEmail);
    setLabel('');
    await onRefresh();
    pushToast('success', 'Règle tarifaire enregistrée et active immédiatement.');
  };

  const toggleRule = async (r: PricingRule) => {
    await adminSavePricingRule({ ...r, active: !r.active }, adminUid, adminEmail);
    await onRefresh();
    pushToast('success', `Règle ${!r.active ? 'activée' : 'désactivée'}.`);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-[#FFF6EB] dark:bg-[#2F2010] border border-[#F28C28]/40 p-4 text-xs text-[#7D4106] dark:text-[#FCD9B6]">
        <strong>Principe de transparence :</strong> CORIAPAY n’invente aucun tarif. Tant qu’aucune règle active ne couvre un corridor et une tranche de montant, la création de transfert est bloquée côté serveur.
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-4"
      >
        <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
          Créer une grille tarifaire (entiers FCFA)
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Pays départ</label>
            <select value={sourceCountry} onChange={(e) => setSourceCountry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Pays destination</label>
            <select value={destCountry} onChange={(e) => setDestCountry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
              {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Opérateur départ</label>
            <select value={sourceOperatorId} onChange={(e) => setSourceOperatorId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
              <option value="*">Tous les opérateurs</option>
              {operators.filter((o) => o.countryCode === sourceCountry).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Opérateur réception</label>
            <select value={destOperatorId} onChange={(e) => setDestOperatorId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
              <option value="*">Tous les opérateurs</option>
              {operators.filter((o) => o.countryCode === destCountry).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Montant min (FCFA)</label>
            <input type="number" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Montant max (FCFA)</label>
            <input type="number" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Frais fixes (FCFA)</label>
            <input type="number" value={fixedFee} onChange={(e) => setFixedFee(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Pourcentage client (%)</label>
            <input type="number" step="0.1" value={percentFee} onChange={(e) => setPercentFee(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Frais min (FCFA)</label>
            <input type="number" value={minFee} onChange={(e) => setMinFee(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Frais max (FCFA)</label>
            <input type="number" value={maxFee} onChange={(e) => setMaxFee(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Coût partenaire (%)</label>
            <input type="number" step="0.1" value={partnerCostPct} onChange={(e) => setPartnerCostPct(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Libellé</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Standard BJ-NE" className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer">
          <Save className="w-4 h-4" />
          Enregistrer la règle tarifaire
        </button>
      </form>

      <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
        {pricingRules.length === 0 ? (
          <p className="text-xs text-[#607368] text-center py-6">
            Aucune grille tarifaire configurée pour le moment. Créez votre première règle ci-dessus pour autoriser les devis de transfert.
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                <th className="py-2 pr-3">Corridor</th>
                <th className="py-2 px-3">Tranche</th>
                <th className="py-2 px-3">Frais client</th>
                <th className="py-2 px-3">Coût partenaire</th>
                <th className="py-2 px-3">Statut</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
              {pricingRules.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 pr-3 font-bold">
                    {r.sourceCountry} → {r.destCountry}
                    <div className="text-[11px] font-normal text-[#607368]">{r.label}</div>
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums">
                    {formatFcfa(r.minAmount)} – {formatFcfa(r.maxAmount)}
                  </td>
                  <td className="py-3 px-3 font-mono">
                    {formatFcfa(r.fixedFee)} + {formatPercentBps(r.percentFeeBps)}
                  </td>
                  <td className="py-3 px-3 font-mono">{formatPercentBps(r.partnerCostBps)}</td>
                  <td className="py-3 px-3">
                    <span className={r.active ? 'text-[#16834B] font-bold' : 'text-[#607368]'}>
                      {r.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleRule(r)}
                      className="px-3 py-1 rounded-lg border border-[#DCE5DF] dark:border-[#244134] font-semibold cursor-pointer"
                    >
                      {r.active ? 'Désactiver' : 'Activer'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function MerchantAccountsPanel({
  countries,
  operators,
  merchantAccounts,
  adminUid,
  adminEmail,
  onRefresh,
  pushToast,
}: CommonProps & {
  countries: Country[];
  operators: Operator[];
  merchantAccounts: MerchantAccount[];
}) {
  const [countryCode, setCountryCode] = useState('BJ');
  const [operatorId, setOperatorId] = useState('bj_mtn');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [instructions, setInstructions] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountName.trim() || !accountNumber.trim()) return;
    await adminSaveMerchantAccount(
      {
        id: makeSafeId('mrc'),
        countryCode,
        operatorId,
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        instructions: instructions.trim() || 'Effectuez le dépôt et conservez la référence opérateur.',
        verified: true,
        active: true,
      },
      adminUid,
      adminEmail
    );
    setAccountName('');
    setAccountNumber('');
    setInstructions('');
    await onRefresh();
    pushToast('success', 'Compte marchand vérifié ajouté.');
  };

  return (
    <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2 font-display font-bold text-sm text-[#123D2B] dark:text-white">
        <Wallet className="w-4 h-4 text-[#16834B]" />
        Comptes marchands vérifiés (affichés à l’étape Paiement)
      </div>
      <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end">
        <div>
          <label className="block font-semibold mb-1">Pays</label>
          <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
            {countries.filter((c) => c.active).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Opérateur</label>
          <select value={operatorId} onChange={(e) => setOperatorId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
            {operators.filter((o) => o.countryCode === countryCode).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block font-semibold mb-1">Titulaire vérifié</label>
          <input value={accountName} onChange={(e) => setAccountName(e.target.value)} required placeholder="CORIAPAY SAS" className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]" />
        </div>
        <div>
          <label className="block font-semibold mb-1">Numéro marchand</label>
          <input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} required placeholder="+229 01XXXXXXXX" className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
        </div>
        <button type="submit" className="py-2 px-3 rounded-xl bg-[#16834B] text-white font-bold cursor-pointer">
          Enregistrer
        </button>
      </form>

      {merchantAccounts.length > 0 && (
        <div className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B] text-xs">
          {merchantAccounts.map((m) => (
            <div key={m.id} className="py-2.5 flex flex-wrap justify-between gap-2">
              <span className="font-bold">{m.countryCode} · {m.operatorId} — {m.accountName}</span>
              <span className="font-mono text-[#16834B] font-semibold">{m.accountNumber}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
