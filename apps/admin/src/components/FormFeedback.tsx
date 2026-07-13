'use client';

import { useActionState } from 'react';
import type { ActionState } from '@/src/lib/actions';
import styles from './admin-pages.module.css';

type FormFeedbackProps = {
  state: ActionState | undefined;
};

export function FormFeedback({ state }: FormFeedbackProps) {
  if (!state?.error && !state?.success) {
    return null;
  }

  if (state.error) {
    return <p className={styles.error}>{state.error}</p>;
  }

  return <p className={styles.success}>{state.success}</p>;
}

type ActionFormProps = {
  action: (prev: ActionState | undefined, formData: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
};

export function ActionForm({ action, children, className }: ActionFormProps) {
  const [state, formAction] = useActionState(action, undefined);

  return (
    <form action={formAction} className={className ?? styles.form}>
      {children}
      <FormFeedback state={state} />
    </form>
  );
}

type SimpleActionButtonProps = {
  label: string;
  action: () => Promise<ActionState>;
  variant?: 'primary' | 'secondary' | 'danger';
};

export function SimpleActionButton({
  label,
  action,
  variant = 'primary',
}: SimpleActionButtonProps) {
  const [state, formAction, pending] = useActionState(
    async (_prev: ActionState | undefined, _formData: FormData) => action(),
    undefined,
  );

  const buttonClass =
    variant === 'danger'
      ? styles.buttonDanger
      : variant === 'secondary'
        ? styles.buttonSecondary
        : styles.button;

  return (
    <form action={formAction}>
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? 'Working…' : label}
      </button>
      <FormFeedback state={state} />
    </form>
  );
}
