import { useEffect, useState } from 'react';

export interface ProviderModelsMap {
  gemini: string[];
  nvidia?: string[];
}

const DEFAULT_PROVIDER_MODELS: ProviderModelsMap = {
  gemini: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-4-neon', 'gemini-4-carbon'],
};

export function useAvailableModels(): ProviderModelsMap {
  const [models, setModels] = useState<ProviderModelsMap>(DEFAULT_PROVIDER_MODELS);

  useEffect(() => {
    let active = true;
    fetch('/api/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.gemini)) {
          setModels(data as ProviderModelsMap);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return models;
}
