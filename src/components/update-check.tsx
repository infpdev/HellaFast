import { Download } from 'lucide-react';
import { Button } from '@/components/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/tooltip';
import logger from '@/lib/logger';

const RELEASES_URL = 'https://github.com/infpdev/HellaFast/releases/latest';

interface UpdateCheckProps {
  availableVersion: string;
}

export function UpdateCheck({ availableVersion }: UpdateCheckProps) {
  async function openReleases(): Promise<void> {
    try {
      await chrome.tabs.create({ url: RELEASES_URL });
    } catch (error) {
      logger.error('Popup', 'Could not open the HellaFast releases page:', error);
    }
  }

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={`Version ${availableVersion} available`}
            className="ext-h-9 ext-w-9 ext-shrink-0 ext-border ext-border-white/80 ext-bg-white/80 ext-text-neutral-950 hover:ext-border-white hover:ext-bg-white/90 hover:ext-text-neutral-950"
            onClick={() => void openReleases()}
            size="icon"
            type="button"
            variant="outline"
          >
            <Download aria-hidden="true" size={16} />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">Version {availableVersion} available</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
