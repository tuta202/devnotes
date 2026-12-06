import { BackToPosts } from "@/components/back-to-posts";
import { ReaderFrame } from "@/components/reader-frame";
import { ToastProvider } from "@/components/ui/toast";

/** Your own reading page: the same frame as a shared note, with a way back to the list instead of "Sign in". */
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
