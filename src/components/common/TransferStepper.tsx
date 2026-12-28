import React from 'react';
import { Check } from 'lucide-react';

interface Step {
  id: number;
  title: string;
  subtitle: string;
}

export function TransferStepper({ currentStep }: { currentStep: 1 | 2 | 3 | 4 }) {
  const steps: Step[] = [
    { id: 1, title: 'Informations', subtitle: 'Demande de transfert' },
    { id: 2, title: 'Confirmation', subtitle: 'Récapitulatif & référence' },
    { id: 3, title: 'Paiement', subtitle: 'Déclaration & preuve' },
    { id: 4, title: 'Traitement', subtitle: 'Vérification & envoi' },
  ];

  return (
    <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-4 sm:p-5">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {steps.map((step, index) => {
          const isDone = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          return (
            <div key={step.id} className="flex items-center gap-3">
              <div
                className={`w-9 h-9 rounded-full flex items-center justify-center font-display font-bold text-sm shrink-0 transition-colors ${
                  isDone
                    ? 'bg-[#16834B] text-white'
                    : isCurrent
                    ? 'bg-[#F28C28] text-white ring-4 ring-[#F28C28]/20'
                    : 'bg-[#EEF3EF] dark:bg-[#1C3329] text-[#607368] dark:text-[#8DA798]'
                }`}
              >
                {isDone ? <Check className="w-4 h-4" /> : step.id}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-xs font-bold truncate ${
                    isCurrent
                      ? 'text-[#F28C28]'
                      : isDone
                      ? 'text-[#16834B] dark:text-[#52D187]'
                      : 'text-[#202B25] dark:text-[#DDEAE3]'
                  }`}
                >
                  {step.title}
                </div>
                <div className="text-[11px] text-[#607368] dark:text-[#8DA798] truncate">
                  {isDone ? 'Terminé' : isCurrent ? 'Étape actuelle' : step.subtitle}
                </div>
              </div>
              {index < steps.length - 1 && (
                <div className="hidden lg:block flex-1 h-px bg-[#DCE5DF] dark:bg-[#1E362B] ml-1" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
