import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Shield, Key, Lock, Activity, Users, Bell, Smartphone, LayoutDashboard, Fingerprint, Globe, FileText, Gauge, ShieldAlert, ShieldCheck, Database, Flag } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';
import { SecurityOverview } from './SecurityOverview';
import { DevicesPanel } from './DevicesPanel';
import { PasskeysPanel } from './PasskeysPanel';
import { SecurityNotificationsPanel } from './SecurityNotificationsPanel';
import { BlockedIPsPanel } from './BlockedIPsPanel';
import { IPWhitelistPanel } from './IPWhitelistPanel';
import { LoginBlockedLogPanel } from './LoginBlockedLogPanel';
import { GeoBlockingPanel } from './GeoBlockingPanel';
import { CityWhitelistPanel } from './CityWhitelistPanel';
import { PasswordResetRequestsPanel } from './PasswordResetRequestsPanel';
import { AclAlertsPanel } from './AclAlertsPanel';
import { RateLimitRealtimeAlerts } from './RateLimitRealtimeAlerts';
import { RateLimitConfigPanel } from './RateLimitConfigPanel';
import { SecurityCleanupPanel } from './SecurityCleanupPanel';
import { AuditLogDashboard } from './AuditLogDashboard';
import { QuarantinePanel } from './QuarantinePanel';
import { MessageReportsPanel } from './MessageReportsPanel';
import { useUserRole } from '@/hooks/system/useUserRole';
import { useSecurityPushNotifications } from '@/hooks/system/useSecurityPushNotifications';

export function SecurityView() {
  const navigate = useNavigate();
  const { hasRole, isSupervisor } = useUserRole();
  const isAdmin = hasRole('admin');
  // Mesmo portão da RLS de `message_reports` (is_admin_or_supervisor).
  const canModerate = isAdmin || isSupervisor;
  const [activeTab, setActiveTab] = useState('overview');
  
  // Initialize security push notifications
  useSecurityPushNotifications();

  return (
    <div className="w-full min-w-0">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-6xl mx-auto space-y-6"
      >
        {/* Header */}
        <div className="flex items-center gap-4">
          <div className="p-3 rounded-xl bg-primary/10">
            <Shield className="w-6 h-6 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold">Central de Segurança</h1>
            <p className="text-muted-foreground">
              Gerencie todas as configurações de segurança da sua conta e sistema
            </p>
          </div>
        </div>

        {/* Realtime Alerts for Admin/Supervisor (mesmo gate do RateLimitDashboard) */}
        {(isAdmin || isSupervisor) && <RateLimitRealtimeAlerts />}

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid h-auto w-full grid-cols-5 md:grid-cols-12">
            <TabsTrigger value="overview" className="gap-2" aria-label="Visão Geral">
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden sm:inline">Visão Geral</span>
            </TabsTrigger>
            <TabsTrigger value="account" className="gap-2" aria-label="Conta">
              <Key className="w-4 h-4" />
              <span className="hidden sm:inline">Conta</span>
            </TabsTrigger>
            <TabsTrigger value="passkeys" className="gap-2" aria-label="Passkeys">
              <Fingerprint className="w-4 h-4" />
              <span className="hidden sm:inline">Passkeys</span>
            </TabsTrigger>
            <TabsTrigger value="devices" className="gap-2" aria-label="Dispositivos">
              <Smartphone className="w-4 h-4" />
              <span className="hidden sm:inline">Dispositivos</span>
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-2" aria-label="Alertas">
              <Bell className="w-4 h-4" />
              <span className="hidden sm:inline">Alertas</span>
            </TabsTrigger>
            {canModerate && (
              <TabsTrigger value="reports" className="gap-2" aria-label="Denúncias">
                <Flag className="w-4 h-4" />
                <span className="hidden sm:inline">Denúncias</span>
              </TabsTrigger>
            )}
            {isAdmin && (
              <>
                <TabsTrigger value="blocked" className="gap-2" aria-label="IPs">
                  <Lock className="w-4 h-4" />
                  <span className="hidden sm:inline">IPs</span>
                </TabsTrigger>
                <TabsTrigger value="geo" className="gap-2" aria-label="Geo">
                  <Globe className="w-4 h-4" />
                  <span className="hidden sm:inline">Geo</span>
                </TabsTrigger>
                <TabsTrigger value="rate-limit" className="gap-2" aria-label="Rate Limit">
                  <Gauge className="w-4 h-4" />
                  <span className="hidden sm:inline">Rate Limit</span>
                </TabsTrigger>
                <TabsTrigger value="audit" className="gap-2" aria-label="Auditoria">
                  <FileText className="w-4 h-4" />
                  <span className="hidden sm:inline">Auditoria</span>
                </TabsTrigger>
                <TabsTrigger value="quarantine" className="gap-2" aria-label="Quarentena">
                  <ShieldAlert className="w-4 h-4" />
                  <span className="hidden sm:inline">Quarentena</span>
                </TabsTrigger>
                <TabsTrigger value="admin" className="gap-2" aria-label="Admin">
                  <Users className="w-4 h-4" />
                  <span className="hidden sm:inline">Admin</span>
                </TabsTrigger>
              </>
            )}
          </TabsList>

          <TabsContent value="overview">
            <SecurityOverview />
          </TabsContent>

          <TabsContent value="account">
            <SecuritySettingsPanel onSwitchTab={setActiveTab} />
          </TabsContent>

          <TabsContent value="passkeys">
            <PasskeysPanel />
          </TabsContent>

          <TabsContent value="devices">
            <DevicesPanel />
          </TabsContent>

          <TabsContent value="notifications">
            <SecurityNotificationsPanel />
          </TabsContent>

          {canModerate && (
            <TabsContent value="reports">
              <MessageReportsPanel />
            </TabsContent>
          )}

          {isAdmin && (
            <>
              <TabsContent value="blocked">
                <div className="space-y-6">
                  <BlockedIPsPanel />
                  <IPWhitelistPanel />
                  <LoginBlockedLogPanel />
                </div>
              </TabsContent>

              <TabsContent value="geo">
                <div className="space-y-6">
                  <GeoBlockingPanel />
                  <CityWhitelistPanel />
                </div>
              </TabsContent>

              <TabsContent value="rate-limit">
                <div className="space-y-6">
                  <RateLimitConfigPanel />
                  <SecurityCleanupPanel />
                </div>
              </TabsContent>

              <TabsContent value="audit">
                <AuditLogDashboard />
              </TabsContent>

              <TabsContent value="quarantine">
                <QuarantinePanel />
              </TabsContent>

              <TabsContent value="admin">
                <div className="space-y-6">
                  <PasswordResetRequestsPanel />
                  <AclAlertsPanel />

                  <div className="grid gap-6 md:grid-cols-2">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Activity className="w-5 h-5 text-primary" />
                          Rate Limit Dashboard
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground">
                          Monitore tentativas de acesso e gerencie rate limiting
                        </p>
                        <Button 
                          variant="outline" 
                          className="mt-4"
                          onClick={() => navigate('/admin/rate-limit')}
                        >
                          Ver Dashboard
                        </Button>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-primary" />
                          Auditoria de Contatos
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground">
                          Veja quem excluiu, restaurou, bloqueou ou desbloqueou cada contato
                        </p>
                        <Button 
                          variant="outline" 
                          className="mt-4"
                          onClick={() => navigate('/admin/auditoria-contatos')}
                        >
                          Ver Trilha
                        </Button>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <ShieldCheck className="w-5 h-5 text-primary" />
                          Proteção de Contatos
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground">
                          Mascaramento, bloqueio de cópia/impressão, marca d'água e limite de fichas
                          por papel
                        </p>
                        <Button 
                          variant="outline" 
                          className="mt-4"
                          onClick={() => navigate('/admin/protecao-contatos')}
                        >
                          Configurar Proteção
                        </Button>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Database className="w-5 h-5 text-primary" />
                          Cache de Prévias de Link
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground">
                          Histórico das limpezas automáticas: removidos, linhas restantes e tamanho
                          da tabela a cada execução
                        </p>
                        <Button 
                          variant="outline" 
                          className="mt-4"
                          onClick={() => navigate('/admin/cache-previas')}
                        >
                          Ver Histórico do Cache
                        </Button>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Users className="w-5 h-5 text-primary" />
                          Gerenciamento de Roles
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm text-muted-foreground">
                          Configure roles e permissões para usuários
                        </p>
                        <Button 
                          variant="outline" 
                          className="mt-4"
                          onClick={() => navigate('/admin/roles')}
                        >
                          Gerenciar Roles
                        </Button>
                      </CardContent>
                    </Card>
                  </div>
                </div>
              </TabsContent>
            </>
          )}
        </Tabs>
      </motion.div>
    </div>
  );
}
