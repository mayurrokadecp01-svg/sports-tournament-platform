import { useLayoutEffect, useRef, useState } from 'react';

interface ActiveAction {
  scopeKey: string;
  requestId: number;
  action: string;
  targetId?: string;
}

interface ActionFeedback {
  scopeKey: string;
  error: string | null;
  success: string | null;
}

export function useScopedAction(scopeKey: string) {
  const [activeAction, setActiveAction] = useState<ActiveAction | null>(null);
  const [feedback, setFeedback] = useState<ActionFeedback | null>(null);
  const requestIdRef = useRef(0);
  const currentScopeRef = useRef(scopeKey);

  useLayoutEffect(() => {
    currentScopeRef.current = scopeKey;
  }, [scopeKey]);

  const begin = (action: string, targetId?: string): number => {
    const requestId = ++requestIdRef.current;
    setActiveAction({ scopeKey, requestId, action, targetId });
    setFeedback({ scopeKey, error: null, success: null });
    return requestId;
  };

  const finish = (requestId: number) => {
    setActiveAction((current) =>
      current?.requestId === requestId ? null : current
    );
  };

  const setError = (error: string) => {
    setFeedback({ scopeKey, error, success: null });
  };

  const setSuccess = (success: string) => {
    setFeedback({ scopeKey, error: null, success });
  };

  const clearFeedback = () => {
    setFeedback({ scopeKey, error: null, success: null });
  };

  return {
    begin,
    finish,
    setError,
    setSuccess,
    clearFeedback,
    isCurrentScope: (expectedScope: string) =>
      currentScopeRef.current === expectedScope,
    isPending: (action: string) =>
      activeAction?.scopeKey === scopeKey && activeAction.action === action,
    pendingTargetId: (action: string) =>
      activeAction?.scopeKey === scopeKey && activeAction.action === action
        ? activeAction.targetId ?? null
        : null,
    error: feedback?.scopeKey === scopeKey ? feedback.error : null,
    success: feedback?.scopeKey === scopeKey ? feedback.success : null,
  };
}
