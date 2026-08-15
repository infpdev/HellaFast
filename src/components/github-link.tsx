import { Github } from 'lucide-react';
import { Button } from '@/components/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/tooltip';

const REPOSITORY_URL = 'https://github.com/infpdev/HellaFast';

export function GitHubLink() {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label="Source code / Support"
            className="ext-h-9 ext-w-9 ext-shrink-0 ext-border ext-border-neutral-800 ext-bg-neutral-900 ext-text-neutral-400 hover:ext-bg-neutral-800 hover:ext-text-neutral-200"
            onClick={() => void chrome.tabs.create({ url: REPOSITORY_URL })}
            size="icon"
            type="button"
            variant="outline"
          >
            <Github aria-hidden="true" size={16} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">Source code / Support</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
