'use client';

import { useState } from 'react';
import { CONSENT_ANNOUNCEMENT, CONSENT_CHECKBOX } from '@vinxa/shared';
import { Button, Card, CardContent, CardHeader, CardTitle, Label } from '@vinxa/ui';

export interface ConsentStepProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  announceCopied: boolean;
  onCopied: () => void;
}

export function ConsentStep({
  checked,
  onCheckedChange,
  announceCopied,
  onCopied,
}: ConsentStepProps) {
  const [copyError, setCopyError] = useState<string | null>(null);

  async function copyAnnouncement(): Promise<void> {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(CONSENT_ANNOUNCEMENT);
      onCopied();
    } catch {
      setCopyError('Could not copy automatically. Select the text and copy it manually.');
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Consent</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="rounded border border-line bg-surface2 p-3 text-sm text-fg">
          “{CONSENT_ANNOUNCEMENT}”
        </p>

        <Button variant="secondary" size="sm" onClick={() => void copyAnnouncement()}>
          Copy announcement
        </Button>
        {announceCopied ? (
          <span className="ml-2 text-xs text-success">Copied</span>
        ) : null}
        {copyError ? (
          <p role="alert" className="text-xs text-rec">
            {copyError}
          </p>
        ) : null}

        <div className="flex items-start gap-3 border-t border-line pt-3">
          <input
            id="consent-checkbox"
            type="checkbox"
            checked={checked}
            onChange={(event) => onCheckedChange(event.target.checked)}
            className="mt-1 h-4 w-4 rounded border-line accent-[var(--accent)]"
          />
          <Label htmlFor="consent-checkbox" className="text-sm leading-6">
            {CONSENT_CHECKBOX}
          </Label>
        </div>
      </CardContent>
    </Card>
  );
}
