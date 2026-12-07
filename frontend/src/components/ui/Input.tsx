import { type InputHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-md border border-[#E5E7EB] bg-white px-3 py-1.5 text-sm text-[#171717] placeholder:text-[#A3A3A3] transition-colors duration-150 focus:border-[#166534] focus:outline-none disabled:cursor-not-allowed disabled:bg-[#F8F9FB] disabled:opacity-60",
        className,
      )}
      {...props}
    />
  ),
);

Input.displayName = "Input";
