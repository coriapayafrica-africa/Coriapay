import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  History,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCoriapay } from '../../context/CoriapayContext';
import { createSupportTicket, fetchUserTickets } from '../../services/coriapayApi';
import {
  analyzeCoriaProof,
  deleteCoriaConversation,
  fetchCoriaConversations,
  fileToBase64,
  saveCoriaConversation,
  sendCoriaClientMessage,
} from '../../services/coriaService';
import type {
  CoriaConversation,
  CoriaDraftComplaint,
  CoriaLanguage,
  CoriaMessage,
} from '../../types/coria';
import type { AppRoute, SupportTicket } from '../../types/coriapay';
import { makeSafeId } from '../../utils/format';
import { CoriaConfidenceBadge, CoriaProofCard } from './CoriaBadgesAndCards';

const WELCOME_MESSAGES: Record<CoriaLanguage, string> = {
  fr: "Bonjour, je suis **CORIA**, l’assistant officiel de CORIAPAY. Je peux vous expliquer comment fonctionne un transfert, calculer vos frais exacts en FCFA, suivre vos propres opérations, examiner une capture de paiement ou préparer une réclamation. Comment puis-je vous aider ?",
  en: "Hello, I am **CORIA**, the official CORIAPAY assistant. I can explain how transfers work, calculate exact FCFA fees, check your own transactions, review a payment screenshot, or draft a support request. How can I help you?",
  ha: "Sannu, ni ne **CORIA**, mataimakin CORIAPAY na hukuma. Zan iya bayyana yadda ake tura kudi, lissafa ainihin kudaden FCFA, duba ma'amalolinka, bincika hoton biyan kudi ko shirya korafi. Ta yaya zan iya taimaka maka?",
};

const QUICK_PROMPTS: Record<CoriaLanguage, string[]> = {
  fr: [
    'Quels pays et opérateurs sont actifs ?',
    'Combien coûte un envoi de 50 000 FCFA du Bénin vers le Niger ?',
    'Comment suivre mon transfert ?',
    'Je veux signaler un problème',
  ],
  en: [
    'Which countries and operators are active?',
    'How much to send 50,000 FCFA from Benin to Niger?',
    'How do I track my transfer?',
    'I want to report an issue',
  ],
  ha: [
    'Wadanne kasashe da kamfanoni ke aiki?',
    'Nawa ne kudin tura 50,000 FCFA daga Benin zuwa Nijar?',
    'Ta yaya zan bi diddigin aikawa ta?',
  ],
};

function renderFormattedText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-[#123D2B] dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function makeWelcomeMessage(lang: CoriaLanguage): CoriaMessage {
  return {
    id: `msg_welcome_${Date.now()}`,
    role: 'assistant',
    text: WELCOME_MESSAGES[lang],
    timestamp: new Date().toISOString(),
    confidenceLabel: 'RECOMMANDATION',
  };
}

export function CoriaClientWidget() {
  const {
    firebaseUser,
    profile,
    countries,
    operators,
    pricingRules,
    settings,
    transactions,
    route,
    navigate,
    ownerGateOpen,
    pushToast,
    reloadUserData,
  } = useCoriapay();

  const [open, setOpen] = useState(false);
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [language, setLanguage] = useState<CoriaLanguage>('fr');
  const [showHistory, setShowHistory] = useState(false);
  const [conversations, setConversations] = useState<CoriaConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>(() => makeSafeId('conv'));
  const [messages, setMessages] = useState<CoriaMessage[]>(() => [makeWelcomeMessage('fr')]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState<string>('');
  const [submittingTicketId, setSubmittingTicketId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Scroll to bottom when messages change while open
  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, sending, analyzingFile]);

  // Load saved conversations for authenticated client
  const loadClientContext = useCallback(async () => {
    if (!firebaseUser) {
      setConversations([]);
      setMyTickets([]);
      return;
    }
    try {
      const [convList, ticketList] = await Promise.all([
        fetchCoriaConversations(firebaseUser.uid, 'CLIENT').catch(() => []),
        fetchUserTickets(firebaseUser.uid).catch(() => []),
      ]);
      setConversations(convList);
      setMyTickets(ticketList);
    } catch {
      // Ignore quietly if offline or index not ready
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (open && firebaseUser) {
      void loadClientContext();
    }
  }, [open, firebaseUser, loadClientContext]);

  // Never show the client CORIA bubble while the private owner gate is open
  if (ownerGateOpen) return null;

  const persistMessages = async (nextMessages: CoriaMessage[], convId: string, lang: CoriaLanguage) => {
    if (!firebaseUser) return;
    const firstUser = nextMessages.find((m) => m.role === 'user');
    const title = firstUser
      ? firstUser.text.slice(0, 60)
      : 'Nouvelle conversation CORIA';
    const conv: CoriaConversation = {
      id: convId,
      userId: firebaseUser.uid,
      mode: 'CLIENT',
      language: lang,
      title,
      messages: nextMessages,
    };
    try {
      await saveCoriaConversation(conv);
      void loadClientContext();
    } catch {
      // Don't block live chat if history persistence fails
    }
  };

  const handleNewConversation = (nextLang: CoriaLanguage = language) => {
    const newId = makeSafeId('conv');
    setActiveConvId(newId);
    setMessages([makeWelcomeMessage(nextLang)]);
    setShowHistory(false);
  };

  const handleLanguageChange = (nextLang: CoriaLanguage) => {
    setLanguage(nextLang);
    if (messages.length === 1 && messages[0].id.startsWith('msg_welcome_')) {
      setMessages([makeWelcomeMessage(nextLang)]);
    }
  };

  const handleSend = async (forcedText?: string) => {
    const text = (forcedText ?? input).trim();
    if (!text || sending || analyzingFile) return;

    const userMsg: CoriaMessage = {
      id: makeSafeId('msg'),
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const reply = await sendCoriaClientMessage({
        message: text,
        language,
        authenticated: Boolean(firebaseUser),
        userId: firebaseUser?.uid,
        userName: profile ? `${profile.firstName} ${profile.lastName}`.trim() : undefined,
        currentRoute: route,
        history: nextHistory,
        countries,
        operators,
        pricingRules,
        settings,
        myTransactions: transactions,
        myTickets,
      });

      const assistantMsg: CoriaMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        text: reply.text,
        timestamp: new Date().toISOString(),
        confidenceLabel: reply.confidenceLabel,
        draftComplaint: reply.draftComplaint,
        suggestedRoute: reply.suggestedRoute,
      };
      const finalMessages = [...nextHistory, assistantMsg];
      setMessages(finalMessages);
      void persistMessages(finalMessages, activeConvId, language);
    } catch (err) {
      setInput(text);
      const errorMsg: CoriaMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        text:
          err instanceof Error
            ? err.message
            : "Je n'ai pas pu traiter votre demande pour le moment.",
        timestamp: new Date().toISOString(),
        confidenceLabel: 'HYPOTHESE',
      };
      setMessages([...nextHistory, errorMsg]);
    } finally {
      setSending(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!validTypes.includes(file.type.toLowerCase())) {
      pushToast('error', 'Format non supporté. Envoyez un fichier JPG, JPEG, PNG ou PDF.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      pushToast('error', 'Fichier trop volumineux (maximum 8 Mo).');
      return;
    }

    const expectedTx = transactions.find((t) => t.id === selectedTxId);
    const userMsg: CoriaMessage = {
      id: makeSafeId('msg'),
      role: 'user',
      text: `Justificatif envoyé pour examen : ${file.name}${
        expectedTx ? ` (comparé à ${expectedTx.reference})` : ''
      }`,
      timestamp: new Date().toISOString(),
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setAnalyzingFile(true);

    try {
      const base64Data = await fileToBase64(file);
      const analysis = await analyzeCoriaProof({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        language,
        expectedTransaction: expectedTx,
      });

      const assistantMsg: CoriaMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        text: `J’ai examiné le justificatif **${file.name}**. Voici le résultat de l’analyse automatique :`,
        timestamp: new Date().toISOString(),
        confidenceLabel: 'ANALYSE_AUTO',
        proofAnalysis: analysis,
      };
      const finalMessages = [...nextMessages, assistantMsg];
      setMessages(finalMessages);
      void persistMessages(finalMessages, activeConvId, language);
    } catch (err) {
      const errorMsg: CoriaMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        text:
          err instanceof Error
            ? err.message
            : "Impossible d'analyser cette pièce pour le moment.",
        timestamp: new Date().toISOString(),
        confidenceLabel: 'HYPOTHESE',
      };
      setMessages([...nextMessages, errorMsg]);
    } finally {
      setAnalyzingFile(false);
    }
  };

  const handleConfirmComplaint = async (msgId: string, draft: CoriaDraftComplaint) => {
    if (!profile) {
      pushToast('info', 'Connectez-vous pour enregistrer votre réclamation.');
      setOpen(false);
      navigate('login');
      return;
    }
    setSubmittingTicketId(msgId);
    try {
      const created = await createSupportTicket({
        user: profile,
        category: draft.ticketCategory,
        subject: draft.subject,
        description: `[Priorité : ${draft.priority} | Catégorie : ${draft.complaintCategory}]\n\n${draft.description}`,
        transactionRef: draft.transactionRef,
      });

      const updated = messages.map((m) =>
        m.id === msgId && m.draftComplaint
          ? {
              ...m,
              confidenceLabel: 'EXECUTE' as const,
              draftComplaint: { ...m.draftComplaint, createdTicketRef: created.reference },
            }
          : m
      );
      setMessages(updated);
      void persistMessages(updated, activeConvId, language);
      void reloadUserData();
      void loadClientContext();
      pushToast('success', `Dossier d’assistance créé : ${created.reference}`);
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors de la création du dossier.'
      );
    } finally {
      setSubmittingTicketId(null);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      await deleteCoriaConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (convId === activeConvId) {
        handleNewConversation();
      }
      pushToast('info', 'Conversation supprimée.');
    } catch {
      pushToast('error', 'Impossible de supprimer cette conversation.');
    }
  };

  const validNavRoutes: AppRoute[] = [
    'home',
    'login',
    'register',
    'dashboard',
    'new-transfer',
    'transactions',
    'history',
    'notifications',
    'profile',
    'kyc',
    'support',
    'settings',
  ];

  return (
    <>
      {/* Floating launcher */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ouvrir CORIA, votre assistant CORIAPAY"
          className="fixed bottom-5 right-5 z-40 group flex items-center gap-2.5 pl-3 pr-4 py-3 rounded-full bg-[#123D2B] hover:bg-[#16834B] text-white shadow-xl shadow-[#123D2B]/30 border border-white/15 transition-all cursor-pointer"
        >
          <span className="w-9 h-9 rounded-full bg-white flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src="/assets/aistudio/l_icone_fec4bb32.jpeg"
              alt="CORIA"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain"
            />
          </span>
          <span className="text-left leading-tight">
            <span className="flex items-center gap-1 font-display font-extrabold text-sm">
              CORIA
              <Sparkles className="w-3.5 h-3.5 text-[#F28C28]" />
            </span>
            <span className="text-[10px] text-emerald-100/90 font-medium block">
              Assistant CORIAPAY
            </span>
          </span>
        </button>
      )}

      {/* Drawer panel */}
      {open && (
        <div className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[430px] h-[min(82vh,680px)] z-50 flex flex-col bg-white dark:bg-[#102019] rounded-2xl shadow-2xl border border-[#DCE5DF] dark:border-[#1E362B] overflow-hidden">
          {/* Header */}
          <div className="bg-[#123D2B] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/l_icone_fec4bb32.jpeg"
                  alt="CORIA"
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-display font-extrabold text-sm leading-tight">
                  <span>CORIA</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#27AE60]" />
                </div>
                <div className="text-[10px] text-emerald-100/85 truncate">
                  Assistant officiel CORIAPAY
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as CoriaLanguage)}
                aria-label="Langue de CORIA"
                className="bg-white/10 text-white text-[11px] font-semibold rounded-lg px-2 py-1 border border-white/15 outline-none cursor-pointer"
              >
                <option value="fr" className="text-[#123D2B]">FR</option>
                <option value="en" className="text-[#123D2B]">EN</option>
                <option value="ha" className="text-[#123D2B]">HA</option>
              </select>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => setShowHistory((s) => !s)}
                  title="Historique des conversations"
                  className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <History className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNewConversation()}
                title="Nouvelle discussion"
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Fermer CORIA"
                className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Safety reminder */}
          <div className="px-3.5 py-2 bg-[#ECF6F0] dark:bg-[#142C21] border-b border-[#DCE5DF] dark:border-[#1E362B] flex items-center gap-2 text-[10px] text-[#123D2B] dark:text-emerald-200 shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16834B] shrink-0" />
            <span>
              Ne partagez jamais votre code PIN, mot de passe ou code OTP dans ce chat.
            </span>
          </div>

          {/* Saved History Drawer */}
          {showHistory ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#F7F9F7] dark:bg-[#0B1611]">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className="text-xs font-bold text-[#123D2B] dark:text-white">
                  Vos conversations ({conversations.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowHistory(false)}
                  className="text-xs font-semibold text-[#16834B] cursor-pointer"
                >
                  Retour au chat
                </button>
              </div>
              {conversations.length === 0 ? (
                <div className="text-xs text-[#607368] text-center py-8">
                  Aucune conversation enregistrée pour le moment.
                </div>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-2 bg-white dark:bg-[#12221B] ${
                      conv.id === activeConvId
                        ? 'border-[#16834B]'
                        : 'border-[#DCE5DF] dark:border-[#1E362B]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveConvId(conv.id);
                        setLanguage(conv.language || 'fr');
                        setMessages(
                          conv.messages && conv.messages.length > 0
                            ? conv.messages
                            : [makeWelcomeMessage(conv.language || 'fr')]
                        );
                        setShowHistory(false);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-bold text-[#123D2B] dark:text-white truncate">
                        {conv.title}
                      </div>
                      <div className="text-[10px] text-[#607368] mt-0.5">
                        {conv.messages?.length || 0} messages · {conv.language.toUpperCase()}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteConversation(conv.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Messages list */}
              <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F7F9F7] dark:bg-[#0B1611]">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const validRoute =
                    msg.suggestedRoute && validNavRoutes.includes(msg.suggestedRoute as AppRoute)
                      ? (msg.suggestedRoute as AppRoute)
                      : null;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                          isUser
                            ? 'bg-[#123D2B] text-white rounded-br-sm'
                            : 'bg-white dark:bg-[#14271E] text-[#202B25] dark:text-[#E8EFEA] border border-[#DCE5DF] dark:border-[#1E362B] rounded-bl-sm'
                        }`}
                      >
                        {!isUser && msg.confidenceLabel && (
                          <div className="mb-1.5">
                            <CoriaConfidenceBadge label={msg.confidenceLabel} />
                          </div>
                        )}
                        <div className="whitespace-pre-wrap">{renderFormattedText(msg.text)}</div>

                        {/* Proof analysis card */}
                        {msg.proofAnalysis && <CoriaProofCard analysis={msg.proofAnalysis} />}

                        {/* Draft complaint confirmation card */}
                        {msg.draftComplaint && (
                          <div className="mt-2.5 p-3 rounded-xl bg-[#F7F9F7] dark:bg-[#0D1A14] border border-[#F28C28]/40 space-y-2 text-[11px]">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#123D2B] dark:text-white">
                                Dossier de réclamation préparé
                              </span>
                              <span className="font-mono text-[10px] font-bold text-[#F28C28]">
                                {msg.draftComplaint.priority}
                              </span>
                            </div>
                            <div>
                              <span className="font-semibold">Objet : </span>
                              {msg.draftComplaint.subject}
                            </div>
                            {msg.draftComplaint.transactionRef && (
                              <div>
                                <span className="font-semibold">Transaction : </span>
                                <span className="font-mono">{msg.draftComplaint.transactionRef}</span>
                              </div>
                            )}
                            <p className="text-[#4B5B52] dark:text-[#A9BEB2]">
                              {msg.draftComplaint.description}
                            </p>

                            {msg.draftComplaint.createdTicketRef ? (
                              <div className="flex items-center gap-1.5 text-[#16834B] font-bold pt-1">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>
                                  Dossier enregistré :{' '}
                                  <span className="font-mono">
                                    {msg.draftComplaint.createdTicketRef}
                                  </span>
                                </span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={submittingTicketId === msg.id}
                                onClick={() =>
                                  void handleConfirmComplaint(msg.id, msg.draftComplaint!)
                                }
                                className="w-full py-2 px-3 rounded-xl bg-[#F28C28] hover:bg-[#dc7a1a] text-white font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                              >
                                {submittingTicketId === msg.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                )}
                                <span>Confirmer et envoyer ma réclamation</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Deep-link button */}
                        {!isUser && validRoute && validRoute !== route && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              navigate(validRoute);
                            }}
                            className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#16834B] hover:text-[#123D2B] dark:text-[#6EE7A6] cursor-pointer"
                          >
                            <span>
                              {validRoute === 'new-transfer'
                                ? 'Aller vers Nouveau transfert'
                                : validRoute === 'transactions'
                                ? 'Voir mes transactions'
                                : validRoute === 'support'
                                ? 'Ouvrir l’espace Assistance'
                                : 'Ouvrir cette page'}
                            </span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {(sending || analyzingFile) && (
                  <div className="flex items-start">
                    <div className="bg-white dark:bg-[#14271E] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-2 text-xs text-[#607368]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#16834B]" />
                      <span>
                        {analyzingFile
                          ? 'CORIA examine votre justificatif...'
                          : 'CORIA prépare votre réponse...'}
                      </span>
                    </div>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              {/* Quick suggestions (initial turn) */}
              {messages.length <= 2 && (
                <div className="px-3 py-2 bg-white dark:bg-[#102019] border-t border-[#EDF2EF] dark:border-[#1E362B] flex flex-wrap gap-1.5 shrink-0">
                  {QUICK_PROMPTS[language].map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#ECF6F0] hover:bg-[#DCEFE4] dark:bg-[#163125] dark:hover:bg-[#1D4030] text-[#123D2B] dark:text-emerald-200 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}

              {/* Optional transaction selector for proof comparison */}
              {firebaseUser && transactions.length > 0 && (
                <div className="px-3 pt-2 bg-white dark:bg-[#102019] border-t border-[#DCE5DF] dark:border-[#1E362B] flex items-center gap-2 text-[10px] shrink-0">
                  <span className="text-[#607368] whitespace-nowrap">Comparer un reçu à :</span>
                  <select
                    value={selectedTxId}
                    onChange={(e) => setSelectedTxId(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0D1A14] px-2 py-1 text-[10px] font-mono outline-none"
                  >
                    <option value="">Aucune transaction sélectionnée</option>
                    {transactions.slice(0, 15).map((tx) => (
                      <option key={tx.id} value={tx.id}>
                        {tx.reference} · {tx.amount.toLocaleString('fr-FR')} FCFA
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
                className="p-3 bg-white dark:bg-[#102019] border-t border-[#EDF2EF] dark:border-[#1E362B] flex items-end gap-2 shrink-0"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  className="hidden"
                  onChange={(e) => void handleFileUpload(e)}
                />
                <button
                  type="button"
                  disabled={analyzingFile || sending}
                  onClick={() => fileInputRef.current?.click()}
                  title="Joindre une capture ou un PDF (max 8 Mo)"
                  className="p-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] text-[#123D2B] dark:text-emerald-200 hover:bg-[#ECF6F0] dark:hover:bg-[#163125] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  rows={1}
                  placeholder={
                    language === 'en'
                      ? 'Ask CORIA a question...'
                      : language === 'ha'
                      ? 'Tambayi CORIA...'
                      : 'Posez votre question à CORIA...'
                  }
                  className="flex-1 resize-none rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0D1A14] px-3 py-2 text-xs text-[#202B25] dark:text-white outline-none focus:border-[#16834B] max-h-24"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || sending || analyzingFile}
                  className="p-2.5 rounded-xl bg-[#F28C28] hover:bg-[#dc7a1a] disabled:opacity-50 text-white transition-colors shrink-0 cursor-pointer"
                  aria-label="Envoyer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}
