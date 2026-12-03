
import React, { useEffect, useRef, useState } from 'react';
import { useNexus } from '../core/NexusContext';
import { Terminal, ChevronUp, ChevronDown, Activity, XCircle } from 'lucide-react';

export const ConsoleLog: React.FC = () => {
    const { logs } = useNexus();
    const endRef = useRef<HTMLDivElement>(null);
    const [expanded, setExpanded] = useState(false);

    // Auto-scroll logic
    useEffect(() => {
        if (expanded && endRef.current) {
            endRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [logs, expanded]);

    // Get last log for minimized view
    const lastLog = logs.length > 0 ? logs[0] : null;

    return (
        <div
            className={`fixed bottom-0 left-0 right-0 z-50 border-t border-slate-800 bg-white/90 backdrop-blur-md transition-all duration-300 shadow-[0_-5px_20px_rgba(0,0,0,0.5)] flex flex-col font-mono text-[10px] ${expanded ? 'h-64' : 'h-8'}`}
        >
            {/* Header / Status Bar (Always Visible) */}
            <div
                className="h-8 shrink-0 flex items-center px-4 cursor-pointer hover:bg-slate-50/50 transition-colors"
                onClick={() => setExpanded(!expanded)}
            >
                <div className="flex items-center gap-2 text-emerald-500 font-bold mr-4">
                    <Terminal className="w-3 h-3" />
                    <span>SYSTEM_LOG</span>
                </div>

                {/* Minimized View: Show last message */}
                {!expanded && lastLog ? (
                    <div className="flex-1 flex items-center gap-2 overflow-hidden opacity-80">
                        <span className="text-slate-500 shrink-0">[{lastLog.time}]</span>
                        <span className={`font-bold shrink-0 ${lastLog.level === 'CRIT' ? 'text-red-500' :
                                lastLog.level === 'WARN' ? 'text-yellow-500' :
                                    lastLog.level === 'SUCCESS' ? 'text-emerald-500' : 'text-blue-500'
                            }`}>{lastLog.level}</span>
                        <span className="text-slate-300 truncate">{lastLog.text}</span>
                    </div>
                ) : (
                    <div className="flex-1 text-slate-600 italic">
                        {!expanded && "Esperando eventos..."}
                    </div>
                )}

                <div className="flex items-center gap-3 text-slate-500">
                    <div className="flex items-center gap-1">
                        <div className={`w-1.5 h-1.5 rounded-full ${logs.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-600'}`}></div>
                        <span>LIVE</span>
                    </div>
                    {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                </div>
            </div>

            {/* Expanded Content */}
            {expanded && (
                <div className="flex-1 overflow-y-auto p-2 space-y-0.5 bg-white/50 custom-scrollbar">
                    {logs.length === 0 && <div className="text-slate-700 italic px-2">&gt; Inicializando log...</div>}
                    {logs.slice().reverse().map(log => ( // Show chronological in expanded
                        <div key={log.id} className="flex gap-2 hover:bg-white/5 px-2 py-0.5 rounded">
                            <span className="text-slate-600 w-14 shrink-0">[{log.time}]</span>
                            <span className={`w-12 shrink-0 font-bold ${log.level === 'CRIT' ? 'text-red-500' :
                                    log.level === 'WARN' ? 'text-yellow-500' :
                                        log.level === 'SYS' ? 'text-purple-500' :
                                            log.level === 'SUCCESS' ? 'text-emerald-500' : 'text-blue-500'
                                }`}>{log.level}</span>
                            <span className="text-emerald-700 w-20 shrink-0">[{log.module}]</span>
                            <span className="text-slate-300 break-words flex-1">{log.text}</span>
                        </div>
                    ))}
                    <div ref={endRef} /> {/* Scroll Target */}
                </div>
            )}
        </div>
    );
};
