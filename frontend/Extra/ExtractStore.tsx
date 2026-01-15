import { create } from 'zustand';

interface ExtractStore {
    hasExtracted: boolean;
    setHasExtracted: (content: boolean) => void;
}

export const useExtractStore = create<ExtractStore>((set, get) => ({
    hasExtracted: false,

    setHasExtracted: (content: boolean) => {
        set({hasExtracted: content});
    }
}));