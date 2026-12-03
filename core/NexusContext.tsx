
import React, { createContext, useContext, useState, ReactNode } from 'react';
import { SystemStatus, StrategicConfig, IntelItem, LogEntry } from '../types';

interface NexusContextType {
  status: SystemStatus;
  setStatus: (s: SystemStatus) => void;
  config: StrategicConfig;
  setConfig: (cfg: StrategicConfig) => void;
  logs: LogEntry[];
  addLog: (level: LogEntry['level'], text: string, module: string) => void;
  queue: IntelItem[];
  addToQueue: (items: IntelItem[]) => void;
  clearQueue: () => void;
  bootSystem: () => void;
  bypassSetup: () => void;
}

const NexusContext = createContext<NexusContextType | undefined>(undefined);

export const NexusProvider = ({ children }: { children: ReactNode }) => {
  const [status, setStatus] = useState<SystemStatus>(SystemStatus.SETUP);
  const [config, setConfigState] = useState<StrategicConfig>({
    orgName: '',
    adversary: '',
    ideology: '',
    tone: '',
    targetAudiences: []
  });
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [queue, setQueue] = useState<IntelItem[]>([]);

  const addLog = (level: LogEntry['level'], text: string, module: string) => {
    setLogs(prev => [{
        id: Math.random().toString(36),
        time: new Date().toLocaleTimeString(),
        level,
        module,
        text
    }, ...prev].slice(0, 100));
  };

  const addToQueue = (items: IntelItem[]) => {
    setQueue(prev => {
        const existingIds = new Set(prev.map(i => i.headline));
        const newItems = items.filter(i => !existingIds.has(i.headline));
        return [...newItems, ...prev];
    });
  };

  const clearQueue = () => setQueue([]);

  const setConfig = (cfg: StrategicConfig) => setConfigState(cfg);

  const bootSystem = () => {
    addLog('SYS', 'Configuración guardada. Iniciando módulos de enlace...', 'BOOT');
    setStatus(SystemStatus.CONNECT); // Siguiente paso: Conectar Redes
  };

  const bypassSetup = () => {
    setConfigState({
        orgName: 'NEXUS_OPERATOR',
        adversary: 'GOBIERNO_CENTRAL',
        ideology: 'LIBERAL_HARDLINE',
        tone: 'REALISMO URBANO', // Corregido: Tono crudo y realista por defecto
        targetAudiences: ['WORKER', 'GENZ']
    });
    addLog('WARN', 'MODO DESARROLLO ACTIVADO: Configuración táctica cargada.', 'DEV');
    setStatus(SystemStatus.CONNECT);
  };

  return (
    <NexusContext.Provider value={{ status, setStatus, config, setConfig, logs, addLog, queue, addToQueue, clearQueue, bootSystem, bypassSetup }}>
      {children}
    </NexusContext.Provider>
  );
};

export const useNexus = () => {
  const context = useContext(NexusContext);
  if (!context) throw new Error("useNexus error");
  return context;
};
