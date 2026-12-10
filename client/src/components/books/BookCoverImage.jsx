import { useState } from "react";
import { BookOpen } from "lucide-react";

const normalizeCoverUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") {
    return "";
  }

  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return "";
  }

  // Upgrade Cloudinary http URLs to https to avoid mixed-content/shield blocks
  if (trimmed.startsWith("http://res.cloudinary.com/")) {
    return trimmed.replace("http://", "https://");
  }

  return trimmed;
};

function BookCoverImage({
  src,
  book,
  title = "Book",
  category = "",
  compact = false,
  className = "h-full w-full object-cover",
}) {
  const rawSrc =
    src ||
    book?.coverImage?.url ||
    book?.cover ||
    (typeof book?.coverImage === "string" ? book.coverImage : "");

  const resolvedSrc = normalizeCoverUrl(rawSrc);
  const [failedSrc, setFailedSrc] = useState("");
  const hasError = Boolean(resolvedSrc) && failedSrc === resolvedSrc;

  if (resolvedSrc && !hasError) {
    return (
      <img
        src={resolvedSrc}
        alt={`${title} cover`}
        className={className}
        onError={() => setFailedSrc(resolvedSrc)}
      />
    );
  }

  if (compact) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#102022] p-1 text-center text-cyan-300">
        <BookOpen size={15} strokeWidth={1.7} />
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0d2426] via-[#102022] to-[#16363a] p-4 text-white">
      <div className="absolute inset-y-0 left-0 w-2 bg-cyan-600/80" />
      <div className="pl-2">
        {category && (
          <span className="inline-block border border-cyan-400/25 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-200">
            {category}
          </span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center px-2 text-center">
        <div className="flex h-11 w-11 items-center justify-center border border-white/10 bg-white/5 text-cyan-300">
          <BookOpen size={22} strokeWidth={1.5} />
        </div>
        <p className="mt-3 line-clamp-3 text-xs font-bold leading-4 text-white/90">
          {title}
        </p>
      </div>

      <div className="pl-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-cyan-300/70">
        Libryo Edition
      </div>
    </div>
  );
}

export default BookCoverImage;
