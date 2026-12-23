import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCentavos } from '../lib/format'

export function ServiceDemandChart({ data, finance }: { data: any[]; finance: boolean }) {
  const rows = data.map((row) => ({
    name: row.serviceLabel,
    Inquiries: row.total,
    Won: row.wonCount,
    wonValue: row.wonValueCentavos ?? 0,
  }))

  if (rows.length === 0) {
    return <p className="py-6 text-sm text-steel">No service demand recorded in this period.</p>
  }

  const height = Math.max(230, rows.length * 46)
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 22, bottom: 4, left: 8 }} barGap={2}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5ebf1" />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6a79' }} axisLine={false} tickLine={false} />
          <YAxis
            type="category"
            dataKey="name"
            width={170}
            tick={{ fontSize: 11, fill: '#334155' }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: any, name: any, item: any) => {
              if (name === 'Inquiries') return [`${value} inquiries`, name]
              if (name === 'Won') {
                return finance
                  ? [`${value} won · ${formatCentavos(item.payload.wonValue, { compact: true })}`, name]
                  : [`${value} won`, name]
              }
              return [value, name]
            }}
            contentStyle={{ borderRadius: 10, borderColor: '#d9e2ea', fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Inquiries" fill="#0b5cad" radius={[0, 5, 5, 0]} maxBarSize={16} />
          <Bar dataKey="Won" fill="#f4c542" radius={[0, 5, 5, 0]} maxBarSize={16} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
