import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Tasks",
  description: "Keep a simple list of tasks in Taskito.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
