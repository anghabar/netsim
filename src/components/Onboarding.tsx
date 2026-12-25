import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Monitor,
  Terminal,
  Beaker,
  Network,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { Button } from './shadcn-ui/button';

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  target?: string;
  icon: React.ReactNode;
  color: string;
}

const onboardingSteps: OnboardingStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to NetSim.dev!',
    description:
      'The next-generation network simulator with VRP-style CLI. We will guide you through key features to get you started designing today.',
    icon: <Sparkles className="w-8 h-8" />,
    color: 'text-warn',
  },
  {
    id: 'sidebar',
    title: 'Device Catalog',
    description:
      'On the left sidebar you have everything you need: routers, switches, endpoints, and ready-to-use labs.',
    target: 'aside',
    icon: <Monitor className="w-8 h-8" />,
    color: 'text-link',
  },
  {
    id: 'canvas',
    title: 'Interactive Canvas',
    description:
      'Drag and drop devices. Create connections by dragging from ports. Double-click to configure.',
    target: 'main',
    icon: <Network className="w-8 h-8" />,
    color: 'text-ok',
  },
  {
    id: 'console',
    title: 'Realistic CLI Console',
    description:
      'Powerful command-line interfaces with intelligent autocomplete and full history management.',
    icon: <Terminal className="w-8 h-8" />,
    color: 'text-link',
  },
  {
    id: 'labs',
    title: 'Guided Labs',
    description:
      'Challenge yourself with real scenarios. Complete objectives to earn badges and improve your networking skills.',
    icon: <Beaker className="w-8 h-8" />,
    color: 'text-pink-500',
  },
  {
    id: 'ready',
    title: 'All Set',
    description: 'Open a guided lab from the sidebar, or drag a device to the canvas and start.',
    icon: <Sparkles className="w-8 h-8" />,
    color: 'text-warn',
  },
];

interface OnboardingProps {
  onComplete: () => void;
  onSkip: () => void;
}

/**
 * Premium Onboarding Tour - Pure Tailwind implementation.
 */
export function Onboarding({ onComplete, onSkip }: OnboardingProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [open, setOpen] = useState(true);

  const totalSteps = onboardingSteps.length;
  const currentStepData = onboardingSteps[activeStep];
  const progress = ((activeStep + 1) / totalSteps) * 100;

  const handleNext = useCallback(() => {
    if (activeStep === totalSteps - 1) {
      setOpen(false);
      setTimeout(onComplete, 300);
    } else {
      setActiveStep((prev) => prev + 1);
    }
  }, [activeStep, totalSteps, onComplete]);

  const handleBack = useCallback(() => {
    setActiveStep((prev) => Math.max(0, prev - 1));
  }, []);

  const handleClose = () => {
    setOpen(false);
    setTimeout(onSkip, 300);
  };

  // Keyboard support
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') handleNext();
      if (e.key === 'ArrowLeft') handleBack();
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleNext, handleBack]);

  // Highlight effect
  useEffect(() => {
    if (currentStepData.target) {
      const element = document.querySelector(currentStepData.target);
      if (element) {
        element.classList.add('onboarding-highlight');
        return () => element.classList.remove('onboarding-highlight');
      }
    }
  }, [currentStepData.target]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-raised animate-fade-in-up"
        onClick={handleClose}
      />

      {/* Modal */}
      <div
        className={cn(
          'relative w-full max-w-sm',
          ' bg-panel',
          ' border border-line',
          'rounded-3xl ',
          'overflow-hidden',
          'animate-fade-in-scale'
        )}
      >
        {/* Progress Bar */}
        <div className="h-1 bg-raised">
          <div
            className="h-full bg-straw text-ink transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-3 right-3 p-2 rounded-lg text-dim hover:text-fg hover:bg-raised transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Content */}
        <div className="p-8 text-center">
          {/* Icon */}
          <div
            className={cn(
              'w-20 h-20 mx-auto mb-6',
              'flex items-center justify-center',
              'bg-raised border border-line rounded-2xl',
              ''
            )}
          >
            <span className={currentStepData.color}>{currentStepData.icon}</span>
          </div>

          {/* Step Counter */}
          <p className="text-[13px] font-bold text-dim mb-2">
            Step {activeStep + 1} of {totalSteps}
          </p>

          {/* Title */}
          <h2 className="text-xl font-bold text-fg mb-3">
            {currentStepData.title}
          </h2>

          {/* Description */}
          <p className="text-sm text-dim leading-relaxed px-4">
            {currentStepData.description}
          </p>

          {/* Dots */}
          <div className="flex items-center justify-center gap-1.5 my-6">
            {onboardingSteps.map((_, i) => (
              <div
                key={i}
                className={cn(
                  'w-2 h-2 rounded-full transition-all duration-200',
                  i === activeStep
                    ? 'bg-straw text-ink w-4'
                    : 'bg-raised hover:bg-raised'
                )}
              />
            ))}
          </div>

          {/* Buttons */}
          <div className="flex gap-3">
            <Button
              variant="secondary"
              size="lg"
              className="flex-1"
              onClick={activeStep === 0 ? handleClose : handleBack}
            >
              {activeStep > 0 && <ChevronLeft className="w-4 h-4 mr-2" />}
              {activeStep === 0 ? 'Skip' : 'Previous'}
            </Button>
            <Button
              onClick={handleNext}
            >
              {activeStep === totalSteps - 1 ? 'Start!' : 'Next'}
              {activeStep < totalSteps - 1 && <ChevronRight className="w-4 h-4 ml-2" />}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Hook to manage Onboarding state and persistence.
 */
const ONBOARDING_KEY = 'netsim-onboarding-completed-v2';

export function useOnboarding() {
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    const completed = localStorage.getItem(ONBOARDING_KEY);
    if (!completed) {
      setTimeout(() => setShowOnboarding(true), 1000);
    }
  }, []);

  const completeOnboarding = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    setShowOnboarding(false);
  }, []);

  const skipOnboarding = useCallback(() => {
    localStorage.setItem(ONBOARDING_KEY, 'skipped');
    setShowOnboarding(false);
  }, []);

  const resetOnboarding = useCallback(() => {
    localStorage.removeItem(ONBOARDING_KEY);
    setShowOnboarding(true);
  }, []);

  return {
    showOnboarding,
    completeOnboarding,
    skipOnboarding,
    resetOnboarding,
  };
}
