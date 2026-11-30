import { Suspense, lazy } from 'react';
import { Conversation, Message, InteractiveMessage, InteractiveButton, LocationMessage } from '@/types/chat';
import { ExternalProductCatalog } from '@/components/catalog/ExternalProductCatalog';
import type { ForwardCallback } from '@/hooks/chat/useForwardMessage';
import type { TransferTargetType } from '../TransferDialog';
