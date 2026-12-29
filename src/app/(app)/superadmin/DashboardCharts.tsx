"use client";
/**
 * Komponen chart dashboard superadmin — dipisah agar bundle recharts (~440 KB)
 * diunduh ASINKRON setelah halaman & statistik tampil, bukan memblokir render.
 */
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from "recharts";
import { Card } from "@/components/ui";

const COLORS = ["#0E7490", "#0B3B5C", "#C9A227", "#10B981", "#F59E0B", "#EF4444", "#8B5CF6", "#06B6D4", "#64748B", "#EC4899"];

export function StatusPieChart({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) return <p className="text-xs text-slate-400">Belum ada data pengajuan.</p>;
  return (
    <Card className="p-5">
      <h3 className="mb-4 font-bold text-[#0F2E4C]">Distribusi Status Pengajuan</h3>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={2}>
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function FacilityTopChart({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) return <p className="text-xs text-slate-400">Belum ada data.</p>;
  return (
    <Card className="p-5">
      <h3 className="mb-4 font-bold text-[#0F2E4C]">10 Fasilitas Teratas (Pengajuan)</h3>
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.map((d) => ({ ...d, name: d.name.replace("Puskesmas ", "") }))} layout="vertical" margin={{ left: 10 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#0E7490" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function ProfessionBarChart({ data }: { data: { name: string; value: number }[] }) {
  if (data.length === 0) return <p className="text-xs text-slate-400">Belum ada data.</p>;
  return (
    <Card className="p-5 lg:col-span-2">
      <h3 className="mb-4 font-bold text-[#0F2E4C]">Distribusi per Profesi</h3>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-18} textAnchor="end" height={60} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
            <Tooltip />
            <Bar dataKey="value" fill="#C9A227" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}
