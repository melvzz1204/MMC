import { CircleAlert } from 'lucide-react'

export default function FormField({ id, label, error, required = false, className, children }) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="mb-2 flex items-center gap-1.5 text-[0.78rem] font-bold uppercase leading-tight tracking-[0.1em] text-ink sm:min-h-[2.1rem]"
      >
        {label}
        {required && (
          <span className="text-[#b42318]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error && (
        <p
          id={`${id}-error`}
          className="mt-1.5 flex items-start gap-1.5 text-[0.82rem] font-medium leading-snug text-[#b42318]"
        >
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
