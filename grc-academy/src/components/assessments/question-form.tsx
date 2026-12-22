"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { saveQuestion } from "@/actions/questions";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button, FormField, Input, Select, Textarea } from "@/components/ui";
import { initialActionState } from "@/lib/action-state";
import { QUESTION_TYPES, QUESTION_TYPE_LABELS, type QuestionType } from "@/lib/validation/questions";

export interface QuestionDraft {
  id?: string;
  type: QuestionType;
  scenario: string;
  prompt: string;
  explanation: string;
  options: { text: string; correct: boolean }[];
  aiAssisted: boolean;
}

const EMPTY: QuestionDraft = {
  type: "single_choice",
  scenario: "",
  prompt: "",
  explanation: "",
  options: [
    { text: "", correct: true },
    { text: "", correct: false },
    { text: "", correct: false },
  ],
  aiAssisted: false,
};
const TRUE_FALSE = [
  { text: "True", correct: true },
  { text: "False", correct: false },
];

function Err({ id, error }: { id: string; error?: string }) {
  return error ? (
    <p id={id} role="alert" className="text-sm text-red-600">
      {error}
    </p>
  ) : null;
}

export function QuestionForm({ moduleId, initial = EMPTY }: { moduleId: string; initial?: QuestionDraft }) {
  const [state, action] = useActionState(saveQuestion, initialActionState);
  const [type, setType] = useState<QuestionType>(initial.type);
  const [options, setOptions] = useState(initial.options);
  const [ai, setAi] = useState(initial.aiAssisted);
  const errors = state.fieldErrors ?? {};
  const single = type !== "multi_select";
  const fixed = type === "true_false";

  const changeType = (next: QuestionType) => {
    setType(next);
    if (next === "true_false") setOptions(TRUE_FALSE);
    else if (type === "true_false") setOptions(EMPTY.options);
    else if (next !== "multi_select") {
      // Keep a single correct answer when switching from multiple select.
      const first = options.findIndex((o) => o.correct);
      setOptions(options.map((o, i) => ({ ...o, correct: i === Math.max(0, first) })));
    }
  };
  const setCorrect = (i: number, checked: boolean) =>
    setOptions(options.map((o, j) => (single ? { ...o, correct: j === i } : j === i ? { ...o, correct: checked } : o)));

  return (
    <form action={action} noValidate className="space-y-5">
      <FormMessage state={state} />
      <input type="hidden" name="moduleId" value={moduleId} />
      {initial.id && <input type="hidden" name="questionId" value={initial.id} />}
      <input type="hidden" name="options" value={JSON.stringify(options)} />

      <FormField id="type" label="Question type">
        <Select id="type" name="type" value={type} onChange={(e) => changeType(e.target.value as QuestionType)}>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {QUESTION_TYPE_LABELS[t]}
            </option>
          ))}
        </Select>
      </FormField>

      {type === "scenario" && (
        <FormField id="scenario" label="Scenario" error={errors.scenario} hint="Describe the situation the learner must judge.">
          <Textarea id="scenario" name="scenario" rows={3} defaultValue={state.values?.scenario ?? initial.scenario} invalid={!!errors.scenario} />
        </FormField>
      )}
      <FormField id="prompt" label="Question" error={errors.prompt}>
        <Textarea id="prompt" name="prompt" rows={2} defaultValue={state.values?.prompt ?? initial.prompt} invalid={!!errors.prompt} />
      </FormField>

      <fieldset aria-describedby={errors.options ? "options-error" : undefined}>
        <legend className="mb-2 text-sm font-medium text-slate-700">
          Answer options <span className="font-normal text-muted">({single ? "mark the correct answer" : "tick every correct answer"})</span>
        </legend>
        <ul className="space-y-2">
          {options.map((o, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                type={single ? "radio" : "checkbox"}
                name="correct-marker"
                checked={o.correct}
                onChange={(e) => setCorrect(i, e.target.checked)}
                aria-label={`Option ${i + 1} is correct`}
                className="size-4 shrink-0"
              />
              <Input
                aria-label={`Option ${i + 1}`}
                value={o.text}
                readOnly={fixed}
                onChange={(e) => setOptions(options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
              />
              {!fixed && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove option ${i + 1}`}
                  disabled={options.length <= 2}
                  onClick={() => setOptions(options.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden className="size-4" />
                </Button>
              )}
            </li>
          ))}
        </ul>
        {!fixed && options.length < (single ? 6 : 8) && (
          <Button type="button" variant="ghost" size="sm" className="mt-2" onClick={() => setOptions([...options, { text: "", correct: false }])}>
            <Plus aria-hidden className="size-4" /> Add option
          </Button>
        )}
        <Err id="options-error" error={errors.options ?? Object.entries(errors).find(([k]) => k.startsWith("options."))?.[1]} />
      </fieldset>

      <FormField id="explanation" label="Explanation (optional)" hint="Shown with the correct answer once the learner has passed or used every attempt.">
        <Textarea id="explanation" name="explanation" rows={2} defaultValue={state.values?.explanation ?? initial.explanation} />
      </FormField>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="aiAssisted" checked={ai} onChange={(e) => setAi(e.target.checked)} className="mt-0.5 size-4 rounded border-slate-300" />
        <span>
          <span className="font-medium text-ink">Drafted with AI assistance</span>
          <span className="block text-muted">The approver must confirm they reviewed it before it can be used.</span>
        </span>
      </label>

      <SubmitButton pendingText="Saving…">{initial.id ? "Save draft" : "Add draft question"}</SubmitButton>
    </form>
  );
}
