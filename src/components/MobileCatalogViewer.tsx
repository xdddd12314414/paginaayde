import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const MobileCatalogViewer = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [containerWidth, setContainerWidth] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 767px)");
    const updateViewport = () => setIsMobile(mediaQuery.matches);

    updateViewport();
    mediaQuery.addEventListener("change", updateViewport);
    return () => mediaQuery.removeEventListener("change", updateViewport);
  }, []);

  useEffect(() => {
    if (!isMobile) return;

    let loadingTask: PDFDocumentLoadingTask | undefined;
    let isCancelled = false;

    const loadDocument = async () => {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        if (isCancelled) return;
        pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
        loadingTask = pdfjsLib.getDocument({ url: "/catalogo-ade-accesorios.pdf" });
        const pdfDocument = await loadingTask.promise;
        if (isCancelled) {
          await pdfDocument.destroy();
          return;
        }
        setDocument(pdfDocument);
      } catch (cause) {
        if (!isCancelled) {
          console.error("Failed to load the mobile catalog preview:", cause);
          setError("No se pudo cargar la vista previa. Puedes abrir o descargar el catálogo.");
          setIsLoading(false);
        }
      }
    };

    void loadDocument();
    return () => {
      isCancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [isMobile]);

  useEffect(() => {
    if (!isMobile) return;
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(Math.floor(entry.contentRect.width));
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [isMobile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!document || !canvas || containerWidth === 0) return;

    let isCancelled = false;
    let renderTask: RenderTask | undefined;

    const renderPage = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const page = await document.getPage(pageNumber);
        if (isCancelled) return;

        const initialViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: containerWidth / initialViewport.width });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const context = canvas.getContext("2d");

        if (!context) {
          throw new Error("Canvas rendering is not supported");
        }

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });

        await renderTask.promise;
        if (!isCancelled) setIsLoading(false);
      } catch (cause) {
        if (!isCancelled) {
          console.error("Failed to render the mobile catalog page:", cause);
          setError("No se pudo mostrar esta página. Puedes abrir o descargar el catálogo.");
          setIsLoading(false);
        }
      }
    };

    void renderPage();

    return () => {
      isCancelled = true;
      renderTask?.cancel();
    };
  }, [containerWidth, document, pageNumber]);

  if (!isMobile) return null;

  return (
    <div className="md:hidden">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-foreground">
          {document ? `Página ${pageNumber} de ${document.numPages}` : "Vista previa del catálogo"}
        </p>
        {document && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPageNumber((current) => Math.max(1, current - 1))}
              disabled={pageNumber === 1}
              aria-label="Página anterior"
              className="grid h-10 w-10 place-items-center rounded-md border border-border text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPageNumber((current) => Math.min(document.numPages, current + 1))}
              disabled={pageNumber === document.numPages}
              aria-label="Página siguiente"
              className="grid h-10 w-10 place-items-center rounded-md border border-border text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div
        ref={containerRef}
        className="relative min-h-48 overflow-hidden rounded-lg border border-white/10 bg-white"
      >
        {isLoading && !error && (
          <p className="absolute inset-0 z-10 grid place-items-center bg-background/80 text-sm text-muted-foreground" role="status">
            Cargando catálogo...
          </p>
        )}
        {error ? (
          <p className="p-6 text-center text-sm text-muted-foreground" role="alert">{error}</p>
        ) : (
          <canvas ref={canvasRef} className="block h-auto max-w-full" aria-label={`Página ${pageNumber} del catálogo`} />
        )}
      </div>
    </div>
  );
};

export default MobileCatalogViewer;
