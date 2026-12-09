import { BackToPosts } from "@/components/back-to-posts";
import { ReaderFrame } from "@/components/reader-frame";
import { ToastProvider } from "@/components/ui/toast";

export default function ReaderLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <ReaderFrame
        home="/admin"
        action={<BackToPosts />}
      >
        {children}
      </ReaderFrame>
    </ToastProvider>
  );
}
