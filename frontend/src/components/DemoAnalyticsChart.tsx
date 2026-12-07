import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PlatformChartPoint } from "@/types/api";

interface DemoAnalyticsChartProps {
  data: PlatformChartPoint[];
}

export default function DemoAnalyticsChart({ data }: DemoAnalyticsChartProps) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
        <XAxis dataKey="platform" tick={{ fontSize: 11, fill: "#595959" }} />
        <YAxis tick={{ fontSize: 11, fill: "#595959" }} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar
          dataKey="spend_inr"
          name="Ad Spend (₹)"
          fill="#737373"
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
        <Bar
          dataKey="attributed_revenue_inr"
          name="Attributed Revenue (₹)"
          fill="#166534"
          radius={[4, 4, 0, 0]}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
