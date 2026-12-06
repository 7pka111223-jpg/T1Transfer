// In-app replacements for window.alert() and window.confirm().
//
// Native dialogs freeze the whole PWA, ignore the brand, and can't be styled;
// in standalone mode some phones show them with the page URL as the title.
// `notify` shows a toast; `confirmAction` opens a branded AlertDialog and
// resolves true/false. Mount <NotifyHost /> once, next to <App />.

import { useRef, useSyncExternalStore } from 'react'
import { Toaster, toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../components/ui/alert-dialog'

type NotifyOptions = { description?: string; duration?: number }

export const notify = {
  success: (message: string, opts?: NotifyOptions) => toast.success(message, opts),
  error: (message: string, opts?: NotifyOptions) => toast.error(message, opts),
  info: (message: string, opts?: NotifyOptions) => toast(message, opts),
}

/** A readable message from any thrown value; never dumps raw JSON at staff. */
export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.') {
  if (err && typeof err === 'object' && 'message' in err && typeof (err as { message: unknown }).message === 'string') {
    const m = (err as { message: string }).message.trim()
    if (m) return m
  }
  return fallback
}

type ConfirmRequest = {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  resolve: (ok: boolean) => void
}

let pending: ConfirmRequest | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Ask a yes/no question in a branded dialog. Resolves true when confirmed. */
export function confirmAction(options: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
  pending?.resolve(false)
  return new Promise((resolve) => {
    pending = { ...options, resolve }
    emit()
  })
}

function settle(ok: boolean) {
  const req = pending
  pending = null
  emit()
  req?.resolve(ok)
}

export function NotifyHost() {
  const req = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => pending,
  )
  const lastReqRef = useRef<ConfirmRequest | null>(null)
  if (req) lastReqRef.current = req
  const display = req ?? lastReqRef.current

  return (
    <>
      <Toaster
        theme="dark"
        position="top-center"
        closeButton
        toastOptions={{
          classNames: {
            toast: 'bg-t1-black border border-t1-red/30 text-t1-cream rounded-2xl shadow-lg shadow-black/40',
            description: 'text-zinc-400',
          },
        }}
      />
      <AlertDialog open={req !== null} onOpenChange={(open) => !open && settle(false)}>
        <AlertDialogContent className="bg-t1-black border border-t1-red/30 rounded-2xl text-t1-cream">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-cinzel font-bold text-t1-cream">{display?.title}</AlertDialogTitle>
            {display?.description && (
              <AlertDialogDescription className="text-zinc-400">{display.description}</AlertDialogDescription>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => settle(false)}
              className="h-11 rounded-xl border-t1-red/30 bg-transparent text-t1-cream hover:bg-t1-red/10"
            >
              {display?.cancelLabel ?? 'Cancel'}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => settle(true)}
              className={`h-11 rounded-xl font-cinzel text-white ${
                display?.destructive
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-gradient-to-r from-t1-red to-t1-dark-red hover:opacity-90'
              }`}
            >
              {display?.confirmLabel ?? 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
