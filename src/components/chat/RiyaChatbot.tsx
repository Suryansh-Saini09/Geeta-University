"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  CheckCircle2,
  PhoneCall,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { INDIAN_STATES, STATE_CITIES } from "@/data/indianLocations";
import type { ChatLink, RiyaChatReply } from "@/lib/chat/riyaKnowledge";

interface ChatMessage {
  id: string;
  sender: "riya" | "user";
  text: string;
  links?: ChatLink[];
  suggestions?: string[];
  showEnquiryForm?: boolean;
}

const INITIAL_MESSAGE: ChatMessage = {
  id: "riya-welcome",
  sender: "riya",
  text: "Hi! I'm Riya, your Geeta University Admissions Assistant. Ask me about courses, fees, GUTS scholarships, hostel & bus routes, placements, or admissions!",
  suggestions: [
    "Programs & Courses",
    "Fee & Scholarships",
    "Admissions 2026",
    "Hostel & Transport",
    "Placements",
    "Talk to Counselor",
  ],
};

function QuickEnquiryCard({
  onSubmitted,
}: {
  onSubmitted: (summary: string) => void;
}) {
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [state, setState] = useState("Haryana");
  const [city, setCity] = useState("");
  const [course, setCourse] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const citySuggestions = STATE_CITIES[state] || [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedMobile = mobile.replace(/\D/g, "");
    if (!name.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!/^\d{10,15}$/.test(cleanedMobile)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!city.trim()) {
      setError("Please enter your city.");
      return;
    }
    if (!course.trim()) {
      setError("Please enter the course you are interested in.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          mobile: cleanedMobile,
          state,
          city: city.trim(),
          course: course.trim(),
          agree: true,
          type: "CHATBOT_ENQUIRY",
          page_url: typeof window !== "undefined" ? window.location.origin + window.location.pathname : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Could not submit your request. Please try again.");
        return;
      }

      setDone(true);
      onSubmitted(
        `Thanks ${name.trim()}! Your callback request for ${course.trim()} has been received. Our admissions counselor will reach out to you shortly on ${cleanedMobile}.`
      );
    } catch {
      setError("Network error while submitting. Please call +91 92787 68000.");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        <span>Callback request submitted successfully!</span>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50/90 p-3 text-xs"
    >
      <div className="flex items-center gap-1.5 font-bold text-[#0A1F44]">
        <PhoneCall className="h-3.5 w-3.5 text-[#E8871A]" />
        <span>Request a Counselor Callback</span>
      </div>

      {error && (
        <p className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-medium text-red-700">
          {error}
        </p>
      )}

      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Full Name *"
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D63D6] focus:outline-none"
        required
      />

      <input
        type="tel"
        value={mobile}
        onChange={(e) => setMobile(e.target.value)}
        placeholder="10-Digit Mobile Number *"
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D63D6] focus:outline-none"
        required
      />

      <div className="grid grid-cols-2 gap-2">
        <select
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            setCity("");
          }}
          aria-label="State"
          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-[#1D63D6] focus:outline-none"
        >
          {INDIAN_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div>
          <input
            type="text"
            list="riya-city-options"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City *"
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D63D6] focus:outline-none"
            required
          />
          {citySuggestions.length > 0 && (
            <datalist id="riya-city-options">
              {citySuggestions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          )}
        </div>
      </div>

      <input
        type="text"
        value={course}
        onChange={(e) => setCourse(e.target.value)}
        placeholder="Program of Interest (e.g., B.Tech CSE, MBA) *"
        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1D63D6] focus:outline-none"
        required
      />

      <button
        type="submit"
        disabled={submitting}
        className="w-full cursor-pointer rounded-lg bg-[#E8871A] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#d4760e] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Submitting..." : "Request Free Counseling"}
      </button>
    </form>
  );
}

export default function RiyaChatbot() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const msgCounterRef = useRef(0);

  const nextMsgId = (prefix: string) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: nextMsgId("user"),
      sender: "user",
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: RiyaChatReply;
        message?: string;
      };

      if (res.ok && json.success && json.data) {
        const data = json.data;
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("riya"),
            sender: "riya",
            text: data.reply,
            links: data.links,
            suggestions: data.suggestions,
            showEnquiryForm: data.showEnquiryForm,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("riya-err"),
            sender: "riya",
            text:
              json.message ||
              "Sorry, I couldn't process that right now. Please try again or call +91 92787 68000.",
            suggestions: ["Programs & Courses", "Fee & Scholarships", "Talk to Counselor"],
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("riya-net"),
          sender: "riya",
          text: "I'm having trouble connecting right now. You can reach Geeta University Admissions directly at +91 92787 68000.",
          links: [{ label: "Contact Us", href: "/contact-us" }],
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleReset = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput("");
  };

  return (
    <div
      className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 ${
        isOpen ? "z-[9995]" : "z-50"
      }`}
    >
      <AnimatePresence mode="wait">
        {!isOpen ? (
          <motion.button
            key="riya-launcher"
            type="button"
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.94 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            onClick={() => setIsOpen(true)}
            aria-label="Need help? Ask Riya - Open Geeta University Chat Assistant"
            className="group relative cursor-pointer select-none overflow-visible text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D63D6] focus-visible:ring-offset-2 rounded-full transition-transform duration-200 hover:scale-[1.03] active:scale-[0.98]"
          >
            {/* Gradient Border Pill */}
            <div className="rounded-full bg-gradient-to-r from-[#2563EB] via-[#6B9DFC] to-[#E8871A] p-[1.75px] shadow-[0_10px_28px_rgba(10,31,68,0.16)] transition-shadow duration-200 group-hover:shadow-[0_14px_34px_rgba(37,99,235,0.24)]">
              <div className="relative flex items-center rounded-full bg-white pl-[74px] pr-5 py-2 sm:pl-[82px] sm:pr-6 sm:py-2.5">
                <div className="flex flex-col">
                  <span className="text-[12.5px] sm:text-[13.5px] font-semibold leading-[1.2] text-[#1D63D6]">
                    Need help?
                  </span>
                  <span className="text-[15.5px] sm:text-[17px] font-bold leading-[1.2] tracking-tight text-[#1E293B]">
                    Ask Riya
                  </span>
                </div>
              </div>
            </div>

            {/* Popping 3D Character Avatar */}
            <div className="pointer-events-none absolute bottom-[2px] left-[10px] sm:left-[12px] h-[74px] w-[56px] sm:h-[82px] sm:w-[62px] overflow-hidden rounded-bl-[26px]">
              <Image
                src="/images/riya-avatar.webp"
                alt="Riya - Geeta University Assistant"
                width={190}
                height={280}
                priority
                className="h-full w-full object-contain object-bottom drop-shadow-[0_2px_6px_rgba(10,31,68,0.18)] transition-transform duration-200 group-hover:-translate-y-0.5"
              />
            </div>
          </motion.button>
        ) : (
          <motion.section
            key="riya-window"
            role="dialog"
            aria-label="Ask Riya - Geeta University Admissions Assistant"
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="fixed inset-x-3 bottom-3 sm:static flex h-[min(560px,calc(100dvh-28px))] w-auto sm:w-[390px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_56px_rgba(10,31,68,0.24)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between bg-gradient-to-r from-[#0A1F44] via-[#122D5E] to-[#1A3A6B] px-4 py-3 text-white">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative h-11 w-11 shrink-0 rounded-full border-2 border-white/80 bg-gradient-to-b from-blue-50 to-white overflow-hidden shadow-sm">
                  <Image
                    src="/images/riya-avatar.webp"
                    alt="Riya"
                    width={96}
                    height={140}
                    className="h-[118%] w-full object-contain object-top pt-0.5"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-sans text-[15px] font-bold leading-tight text-white truncate">
                      Riya
                    </h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Online
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-200 truncate">
                    Geeta University Admissions Assistant
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  title="Restart conversation"
                  aria-label="Restart conversation"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  title="Close chat"
                  aria-label="Close chat"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>

            {/* Messages Container */}
            <div
              data-lenis-prevent
              className="flex-1 space-y-3.5 overflow-y-auto bg-[#F7F9FC] px-3.5 py-4"
            >
              {messages.map((msg, idx) => {
                const isLastMessage = idx === messages.length - 1;
                const isRiya = msg.sender === "riya";

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isRiya ? "items-start" : "items-end"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-xs ${
                        isRiya
                          ? "rounded-tl-sm border border-slate-200/80 bg-white text-slate-800"
                          : "rounded-tr-sm bg-[#0A1F44] text-white"
                      }`}
                    >
                      <p className="whitespace-pre-line">{msg.text}</p>

                      {/* Action Links */}
                      {isRiya && msg.links && msg.links.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {msg.links.map((link) =>
                            link.external ? (
                              <a
                                key={`${msg.id}-${link.href}`}
                                href={link.href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#1D63D6]/20 bg-blue-50/70 px-2.5 py-1 text-[11.5px] font-semibold text-[#1D63D6] transition-colors hover:bg-[#1D63D6] hover:text-white"
                              >
                                <span>{link.label}</span>
                                <ArrowUpRight className="h-3 w-3 shrink-0" />
                              </a>
                            ) : (
                              <Link
                                key={`${msg.id}-${link.href}`}
                                href={link.href}
                                onClick={() => setIsOpen(false)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#1D63D6]/20 bg-blue-50/70 px-2.5 py-1 text-[11.5px] font-semibold text-[#1D63D6] transition-colors hover:bg-[#1D63D6] hover:text-white"
                              >
                                <span>{link.label}</span>
                                <ArrowUpRight className="h-3 w-3 shrink-0" />
                              </Link>
                            )
                          )}
                        </div>
                      )}

                      {/* Optional Inline Callback Form */}
                      {isRiya && msg.showEnquiryForm && (
                        <QuickEnquiryCard
                          onSubmitted={(summary) => {
                            setMessages((prev) => [
                              ...prev,
                              {
                                id: nextMsgId("riya-enq-ok"),
                                sender: "riya",
                                text: summary,
                                suggestions: ["Programs & Courses", "Fee & Scholarships"],
                              },
                            ]);
                          }}
                        />
                      )}
                    </div>

                    {/* Quick Reply Chips (shown on latest Riya response) */}
                    {isRiya &&
                      isLastMessage &&
                      !isLoading &&
                      msg.suggestions &&
                      msg.suggestions.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {msg.suggestions.map((chip) => (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => void sendMessage(chip)}
                              className="cursor-pointer inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0A1F44] shadow-2xs transition-all hover:border-[#E8871A] hover:bg-amber-50/60 hover:text-[#b45f06]"
                            >
                              <Sparkles className="h-3 w-3 text-[#E8871A]" />
                              <span>{chip}</span>
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })}

              {/* Typing Indicator */}
              {isLoading && (
                <div className="flex items-start">
                  <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm border border-slate-200/80 bg-white px-3.5 py-3 shadow-xs">
                    <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 rounded-full bg-slate-400 animate-bounce" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Form */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Riya about courses, fees, hostel..."
                maxLength={500}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:border-[#1D63D6] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#E8871A] text-white transition-colors hover:bg-[#d4760e] disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
