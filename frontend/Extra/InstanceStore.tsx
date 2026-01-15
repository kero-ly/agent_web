import { create } from 'zustand';

interface InstanceStore {
    hasInited: boolean;
    hasConfigured: boolean;
    setHasInited: (content: boolean) => void;
    setHasConfigured: (content: boolean) => void;
}

export const useInstanceStore = create<InstanceStore>((set, get) => ({
    hasInited: false,
    hasConfigured: false,

    setHasInited: (content: boolean) => {
        set({hasInited: content});
    },

    setHasConfigured: (content: boolean) => {
        set({hasConfigured: content});
    }
}));