import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Organize project tasks, groups, schedules, and progress in Taskito.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function WorksLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
