// These pages exist only for the Mia Snow YouTube tool (they are the pages
// Google asks for), not for the ThisIzATL blog: no site header or footer, and
// nothing on the site links to them. They stay open to search engines so
// Google can find and verify them.
export default function MiaSnowToolLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
