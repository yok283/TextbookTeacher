type Props = { tone: "green" | "amber" | "blue" | "red" | "gray"; children: React.ReactNode };
export default function StatusPill({ tone, children }: Props) { return <span className={`status-pill status-${tone}`}><i />{children}</span>; }
