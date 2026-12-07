import { useEffect, useState } from "react";
import { Check, Copy, Download, ExternalLink } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/Button";

interface QrCodeCardProps {
  url: string;
  label: string;
  slug: string;
  compact?: boolean;
}

export function QrCodeCard({ url, label, slug, compact = false }: QrCodeCardProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, {
      width: compact ? 144 : 176,
      margin: 1,
      color: {
        dark: "#171717",
        light: "#FFFFFF",
      },
    })
      .then((img) => {
        if (active) setDataUrl(img);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [url, compact]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  const handleDownloadSvg = async () => {
    try {
      const svgMarkup = await QRCode.toString(url, {
        type: "svg",
        width: 256,
        margin: 1,
        color: { dark: "#171717", light: "#FFFFFF" },
      });
      const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `marketmate-qr-${slug}.svg`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      // Ignore download errors if blocked.
    }
  };

  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-[#E5E7EB] bg-white p-3.5 text-center">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={`QR code linking to ${label}`}
          width={compact ? 144 : 176}
          height={compact ? 144 : 176}
          className="rounded border border-[#E5E7EB] bg-white p-1"
        />
      ) : (
        <div
          role="status"
          className="flex h-36 w-36 items-center justify-center rounded border border-[#E5E7EB] bg-[#F8F9FB] text-xs text-[#595959]"
        >
          Generating QR...
        </div>
      )}
      <p className="max-w-full truncate font-mono text-[11px] text-[#595959]" title={url}>
        {url}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopy()}>
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#166534]" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={() => void handleDownloadSvg()}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          SVG
        </Button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2.5 text-xs font-medium text-[#171717] hover:bg-[#F8F9FB]"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          Open
        </a>
      </div>
    </div>
  );
}
