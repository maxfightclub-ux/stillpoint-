/** Shared page shell: centered column, generous quiet spacing. */

interface ScreenProps {
  children: React.ReactNode;
  /** Tailwind max-width class. */
  width?: string;
}

export default function Screen({
  children,
  width = "max-w-2xl",
}: ScreenProps) {
  return (
    <main className={`mx-auto w-full ${width} animate-fade-up px-6 py-12 sm:py-16`}>
      {children}
    </main>
  );
}
