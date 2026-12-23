export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="min-h-screen bg-[#081116] text-[#F4F6F5]">{children}</div>;
}
