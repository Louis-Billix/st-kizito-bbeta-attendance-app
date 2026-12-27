import {assetUrl, SCHOOL_NAME} from '../types';
import type {PrintableReport} from '../views/RecordsView';

interface PrintViewProps {
  report: PrintableReport | null;
}

export function PrintView({report}: PrintViewProps) {
  if (!report) return null;

  return (
    <div id="print-root" className="p-2">
      <div className="flex items-center gap-3 mb-4 pb-2 border-b-2 border-[#12355b]">
        <img
          src={assetUrl('school-badge.png')}
          alt=""
          className="w-12 h-12 object-contain"
        />
        <div>
          <h2 className="text-lg font-bold text-[#12355b] leading-tight">{SCHOOL_NAME}</h2>
          <h3 className="text-sm font-semibold text-[#334659]">{report.title}</h3>
          {report.subtitle && <p className="text-xs text-[#52667a]">{report.subtitle}</p>}
        </div>
      </div>

      {report.mode === 'summary' &&
        report.rows?.map((group) => (
          <div key={group.cls} className="mb-4">
            <h4 className="font-bold text-sm text-[#12355b] mb-1">{group.cls}</h4>
            <table>
              <thead>
                <tr>
                  <th>Reg No.</th>
                  <th>Learner</th>
                  <th>Days Present</th>
                  <th>Days Absent</th>
                  <th>Day %</th>
                  <th>Preps Present</th>
                  <th>Preps Absent</th>
                  <th>Preps %</th>
                </tr>
              </thead>
              <tbody>
                {group.items.map((item, idx) => (
                  <tr key={`${item.reg}_${item.name}_${idx}`}>
                    <td>{item.reg || '—'}</td>
                    <td>
                      {item.name}
                      {item.left ? ' (left)' : ''}
                    </td>
                    <td>{item.dayP}</td>
                    <td>{item.dayA}</td>
                    <td>{item.dayPc}</td>
                    <td>{item.prepsP}</td>
                    <td>{item.prepsA}</td>
                    <td>{item.prepsPc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {report.mode === 'date' &&
        report.rows?.map((group) => (
          <div key={group.cls} className="mb-4">
            <h4 className="font-bold text-sm text-[#12355b] mb-1">{group.cls}</h4>
            <table>
              <thead>
                <tr>
                  <th>Reg No.</th>
                  <th>Learner</th>
                  {report.sessions?.includes('day') && <th>Day</th>}
                  {report.sessions?.includes('preps') && <th>Night Preps</th>}
                </tr>
              </thead>
              <tbody>
                {group.items.map((item, idx) => (
                  <tr key={`${item.reg}_${item.name}_${idx}`}>
                    <td>{item.reg || '—'}</td>
                    <td>{item.name}</td>
                    {report.sessions?.includes('day') && <td>{item.dayStatus}</td>}
                    {report.sessions?.includes('preps') && <td>{item.prepsStatus}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {report.mode === 'single' && report.single && (
        <div>
          <p className="mb-2 text-xs">
            <strong>Day:</strong> {report.single.daySummary}
            <br />
            <strong>Night Preps:</strong> {report.single.prepsSummary}
          </p>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Class</th>
                <th>Type</th>
                <th>Day</th>
                <th>Night Preps</th>
              </tr>
            </thead>
            <tbody>
              {report.single.history.map((h, idx) => (
                <tr key={`${h.date}_${idx}`}>
                  <td>{h.date}</td>
                  <td>{h.cls}</td>
                  <td>{h.type}</td>
                  <td>{h.dayStatus}</td>
                  <td>{h.prepsStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
