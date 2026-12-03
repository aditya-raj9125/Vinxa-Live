'use client';

import { useState } from 'react';
import {
  Button,
  CommandPalette,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@vinxa/ui';

export function InteractiveDemos() {
  const [paletteOpen, setPaletteOpen] = useState(false);

  return (
    <div className="space-y-6">
      <Tabs defaultValue="one">
        <TabsList>
          <TabsTrigger value="one">Notes</TabsTrigger>
          <TabsTrigger value="two">Transcript</TabsTrigger>
        </TabsList>
        <TabsContent value="one" className="text-sm text-muted">
          Notes tab content.
        </TabsContent>
        <TabsContent value="two" className="text-sm text-muted">
          Transcript tab content.
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap items-center gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog title</DialogTitle>
              <DialogDescription>Focus trap, escape close and aria wiring included.</DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-2">
              <Label htmlFor="demo-input">Email</Label>
              <Input id="demo-input" placeholder="you@company.com" />
            </div>
            <DialogFooter>
              <Button variant="secondary">Cancel</Button>
              <Button>Continue</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary">Open menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem>Rename</DropdownMenuItem>
            <DropdownMenuItem>Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost">Hover me</Button>
          </TooltipTrigger>
          <TooltipContent>Tooltip content</TooltipContent>
        </Tooltip>

        <Button variant="outline" onClick={() => setPaletteOpen(true)}>
          Open ⌘K shell
        </Button>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
