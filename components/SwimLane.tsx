import React from 'react';
import { ProcessStep, SwimLaneData } from '../types';
import { Database, FileText, Diamond, AlertTriangle } from 'lucide-react';

interface SwimLaneProps {
  data: SwimLaneData;
  activeStepIndex: number; 
  onNodeClick: (step: ProcessStep) => void;
  zoomLevel: number;
}

const SwimLane: React.FC<SwimLaneProps> = ({ data, activeStepIndex, onNodeClick, zoomLevel }) => {
  const lanes = data?.lanes || [];
  const steps = data?.steps || [];
  
  // -- SCALED LAYOUT CONFIG --
  // We apply zoomLevel directly to dimensions instead of using CSS transform
  // to ensure position: sticky works correctly relative to the scroll container.
  const COL_WIDTH = 240 * zoomLevel; 
  const ROW_HEIGHT = 160 * zoomLevel;
  const HEADER_WIDTH = 220 * zoomLevel;
  const TOP_PADDING = 80 * zoomLevel;
  
  // Calculate width based on max sequence to handle gaps or sparse processes
  const maxSequence = steps.length > 0 ? Math.max(...steps.map(s => s.sequence)) : 0;
  const totalWidth = HEADER_WIDTH + (maxSequence * COL_WIDTH) + (200 * zoomLevel); 
  const totalHeight = (lanes.length * ROW_HEIGHT) + TOP_PADDING;

  // -- HELPER: Calculate Node Center --
  const getNodeCenter = (sequence: number, laneName: string) => {
    const laneIndex = lanes.indexOf(laneName);
    if (laneIndex === -1) return { x: 0, y: 0 };

    const x = HEADER_WIDTH + ((sequence - 1) * COL_WIDTH) + (COL_WIDTH / 2);
    const y = TOP_PADDING + (laneIndex * ROW_HEIGHT) + (ROW_HEIGHT / 2);
    return { x, y };
  };

  // Generate SVG Paths for connections
  const renderConnections = () => {
    const paths = [];
    const sortedSteps = [...steps].sort((a, b) => a.sequence - b.sequence);

    for (let i = 0; i < sortedSteps.length - 1; i++) {
      const startStep = sortedSteps[i];
      const endStep = sortedSteps[i+1];

      const start = getNodeCenter(startStep.sequence, startStep.lane);
      const end = getNodeCenter(endStep.sequence, endStep.lane);

      // Bezier Curve Logic
      const controlPointX1 = start.x + (COL_WIDTH * 0.5);
      const controlPointX2 = end.x - (COL_WIDTH * 0.5);
      
      const d = `M ${start.x} ${start.y} C ${controlPointX1} ${start.y}, ${controlPointX2} ${end.y}, ${end.x} ${end.y}`;

      const isActive = activeStepIndex > i;

      paths.push(
        <path 
          key={`conn-${i}`}
          d={d}
          fill="none"
          stroke={isActive ? "#1e3a8a" : "#94a3b8"} 
          strokeWidth={isActive ? 3 * zoomLevel : 2 * zoomLevel}
          strokeDasharray={isActive ? "none" : "5,5"}
          className="transition-all duration-500"
        />
      );
      
      paths.push(
        <circle 
          key={`dot-${i}`} 
          cx={end.x} cy={end.y} r={3 * zoomLevel}
          fill={isActive ? "#1e3a8a" : "#94a3b8"} 
        />
      );
    }
    return paths;
  };

  return (
    <div className="overflow-auto bg-slate-100 h-full w-full relative shadow-inner">
      <div 
         style={{ 
           width: totalWidth, 
           height: totalHeight,
         }}
         className="relative bg-white"
      >
        
        {/* -- STICKY COLUMN (Headers & Legend) -- */}
        <div 
            className="sticky left-0 top-0 z-30 flex flex-col h-full pointer-events-none" 
            style={{ width: HEADER_WIDTH }}
        >
            {/* Top-Left Corner (Legend Container) */}
            <div 
                style={{ height: TOP_PADDING }} 
                className="bg-white border-r border-slate-200 border-b flex items-center justify-center p-2 relative pointer-events-auto"
            >
                {/* Compact Legend */}
                <div className="flex flex-col gap-1 text-[10px] font-bold text-slate-500 w-full">
                     <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-red-600"></div>PRP (Risk)</div>
                     <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-green-600"></div>AR (Control)</div>
                     <div className="flex items-center gap-1.5"><div className="w-2 h-2 border border-dashed border-red-500 bg-red-50"></div>Design Gap</div>
                </div>
            </div>

            {/* Lane Headers */}
            {lanes.map((lane) => (
                <div 
                  key={lane}
                  className="bg-slate-50 border-r border-b border-slate-300 flex items-center px-4 font-bold text-slate-700 text-xs shadow-[2px_0_5px_rgba(0,0,0,0.05)] pointer-events-auto"
                  style={{ height: ROW_HEIGHT }}
                >
                  <span style={{ fontSize: `${12 * zoomLevel}px` }}>{lane}</span>
                </div>
            ))}
        </div>

        {/* -- SVG Layer for Connectors -- */}
        <svg 
          className="absolute top-0 left-0 pointer-events-none z-0" 
          width={totalWidth} 
          height={totalHeight}
        >
          {renderConnections()}
        </svg>

        {/* -- Steps & Backgrounds -- */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-10">
           {/* Render horizontal lane backgrounds (visual only) */}
           {lanes.map((_, idx) => (
              <div 
                key={`bg-${idx}`} 
                className="w-full border-b border-slate-100 absolute left-0 z-0" 
                style={{ top: TOP_PADDING + (idx * ROW_HEIGHT), height: ROW_HEIGHT }}
              />
           ))}

           {steps.map((step) => {
             const laneIndex = lanes.indexOf(step.lane);
             if (laneIndex === -1) return null;

             const isActive = steps.findIndex(s => s.id === step.id) === activeStepIndex;
             // Calculate absolute position
             const top = TOP_PADDING + (laneIndex * ROW_HEIGHT) + (ROW_HEIGHT / 2) - (50 * zoomLevel);
             const left = HEADER_WIDTH + ((step.sequence - 1) * COL_WIDTH) + (COL_WIDTH / 2) - (80 * zoomLevel);
             
             const width = 160 * zoomLevel;
             const height = 100 * zoomLevel;
             const decisionSize = 110 * zoomLevel;

             return (
               <div
                 key={step.id}
                 onClick={() => onNodeClick(step)}
                 className={`
                   absolute flex flex-col items-center justify-center p-3
                   border-2 shadow-sm text-center bg-white z-10 cursor-pointer pointer-events-auto transition-all duration-300
                   ${isActive ? 'scale-110 border-blue-600 shadow-xl ring-4 ring-blue-100' : 'border-slate-300 hover:border-slate-500 hover:shadow-md'}
                   ${step.type === 'decision' ? 'rotate-45 rounded-sm' : 'rounded-lg'}
                   ${step.type === 'document' ? 'rounded-tr-2xl' : ''}
                   ${step.designGap ? 'border-dashed border-red-500 bg-red-50/50' : ''}
                 `}
                 style={{ 
                     top, 
                     left,
                     width: step.type === 'decision' ? decisionSize : width,
                     height: step.type === 'decision' ? decisionSize : height,
                     fontSize: `${10 * zoomLevel}px`
                 }}
               >
                 {/* Content Wrapper */}
                 <div className={`flex flex-col items-center justify-center w-full h-full ${step.type === 'decision' ? '-rotate-45' : ''}`}>
                    
                    {step.type === 'system' && <Database size={12 * zoomLevel} className="text-slate-400 mb-0.5"/>}
                    {step.type === 'document' && <FileText size={12 * zoomLevel} className="text-slate-400 mb-0.5"/>}
                    
                    {step.designGap && (
                      <div className="absolute text-red-600 flex flex-col items-center animate-bounce" style={{ top: `-${24 * zoomLevel}px` }}>
                        <AlertTriangle size={14 * zoomLevel} fill="currentColor" className="text-red-100 stroke-red-600"/>
                        <span className="font-bold uppercase bg-white px-1" style={{ fontSize: `${8 * zoomLevel}px` }}>Gap</span>
                      </div>
                    )}

                    <span className="font-bold text-slate-400 absolute top-1 right-2" style={{ fontSize: `${9 * zoomLevel}px` }}>#{step.sequence}</span>
                    <p className="font-medium text-slate-800 leading-tight line-clamp-4 px-1">
                      {step.description}
                    </p>
                 </div>

                 {/* Risk Badge */}
                 {step.risk && (
                   <div 
                      className={`absolute w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center font-bold border border-white shadow ${step.type === 'decision' ? '-rotate-45' : ''}`}
                      style={{ 
                          top: `-${8 * zoomLevel}px`, 
                          left: `-${8 * zoomLevel}px`,
                          width: `${24 * zoomLevel}px`,
                          height: `${24 * zoomLevel}px`,
                          fontSize: `${9 * zoomLevel}px`
                      }}
                   >
                     {step.risk.id}
                   </div>
                 )}

                 {/* Control Badge */}
                 {step.control && (
                   <div 
                      className={`absolute w-6 h-6 rounded-full bg-green-600 text-white flex items-center justify-center font-bold border border-white shadow ${step.type === 'decision' ? '-rotate-45' : ''}`}
                      style={{ 
                          bottom: `-${8 * zoomLevel}px`, 
                          right: `-${8 * zoomLevel}px`,
                          width: `${24 * zoomLevel}px`,
                          height: `${24 * zoomLevel}px`,
                          fontSize: `${9 * zoomLevel}px`
                      }}
                   >
                     {step.control.id}
                   </div>
                 )}
               </div>
             );
           })}
        </div>
      </div>
    </div>
  );
};

export default SwimLane;