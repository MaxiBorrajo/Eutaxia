import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export interface KnowledgeBaseFieldValues {
  name: string;
  description: string;
}

interface KnowledgeBaseFieldsProps {
  values: KnowledgeBaseFieldValues;
  onChange: (values: KnowledgeBaseFieldValues) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** Name and description of a base, shared by the create form and the edit dialog. */
export function KnowledgeBaseFields({ values, onChange, disabled, autoFocus }: KnowledgeBaseFieldsProps) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5 text-xs font-medium">
        Name
        <Input
          value={values.name}
          onChange={(event) => onChange({ ...values, name: event.target.value })}
          placeholder="For example, Concurrent Programming"
          maxLength={100}
          autoFocus={autoFocus}
          disabled={disabled}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-xs font-medium">
        <span>
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </span>
        <Textarea
          value={values.description}
          onChange={(event) => onChange({ ...values, description: event.target.value })}
          placeholder="What the material covers"
          maxLength={1000}
          rows={3}
          disabled={disabled}
        />
      </label>
    </div>
  );
}
