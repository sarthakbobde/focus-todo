import { create } from 'zustand'

// A one-shot message between the command palette and the task box: text to put in the quick-add field.
export const useUi = create<{ draft: string | null; setDraft: (d: string | null) => void }>((set) => ({ draft: null, setDraft: (draft) => set({ draft }) }))
