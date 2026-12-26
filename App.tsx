import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Alert,
  AppState,
  BackHandler,
  Image,
  Linking,
  Modal,
  Pressable,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as NativeStatusBar,
  StyleSheet,
  View,
} from 'react-native';
import * as Updates from 'expo-updates';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './src/components/LocalizedText';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import {
  SafeAreaProvider,
  SafeAreaView as SafeAreaContextView,
} from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';
import {
  PlayfairDisplay_500Medium,
  PlayfairDisplay_600SemiBold,
} from '@expo-google-fonts/playfair-display';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Ionicons } from '@expo/vector-icons';
import AuthScreen, { type AuthMode, type ProviderCategory } from './src/screens/AuthScreen';
import BudgetManagerScreen from './src/screens/BudgetManagerScreen';
import { ChatPanel, CoupleCollaborationScreen, GuestCollaborationScreen } from './src/screens/CollaborationScreen';
import DashboardScreen from './src/screens/DashboardScreen';
import InvitationBuilderScreen from './src/screens/InvitationBuilderScreen';
import GuestManagerScreen from './src/screens/GuestManagerScreen';
import GuestCheckInScreen from './src/screens/GuestCheckInScreen';
import LegalScreen, { type LegalDocumentSlug } from './src/screens/LegalScreen';
import SplashScreen from './src/screens/SplashScreen';
import SupportScreen from './src/screens/SupportScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import WeddingSetupScreen from './src/screens/WeddingSetupScreen';
import AdminAnnouncements from './src/components/AdminAnnouncements';
import VenueMapCard from './src/components/VenueMapCard';
import ThemeStatusBar from './src/components/ThemeStatusBar';
import { AppPreferencesProvider, useAppPreferences } from './src/preferences/AppPreferencesContext';
import ProviderDashboardScreen from './src/screens/ProviderDashboardScreen';
import ProviderMarketplaceScreen from './src/screens/ProviderMarketplaceScreen';
import { ApiRequestError, apiRequest } from './src/lib/api';
import { missingSupabaseSettings, supabase } from './src/lib/supabase';
import type {
  GuestSessionResponse,
  DelegatedModule,
  InvitationPortal,
  RsvpSubmission,
  StudioAsset,
  StudioDocument,
  StudioProject,
  StudioTemplate,
  WeddingSummary,
} from './src/lib/types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
import { getRuntimeLocale } from './src/i18n';
import { colors, createThemedStyles } from './src/theme';

type Screen = 'home' | 'budget' | 'guests' | 'services' | 'studio' | 'invitation-builder' | 'support' | 'collaboration' | 'chat' | 'checkin' | 'settings';
type AppRoute = 'auth' | 'guest-rsvp' | 'guest-workspace' | 'legal' | 'setup' | 'provider' | Screen;
type LegalRoute = LegalDocumentSlug | null;
type StudioTab = 'editor' | 'assets' | 'published';
type StartupProgress = (progress: number, message: string) => void;
const photos = {
  invitation:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDdwCpXCoEvscZE8fSHXorohQINuwAwThBQ2j8UBwgB4OfGWJnJZam5HkdosEN-6bHugEnKkDf-mRL-wSlL0HSJuVgWVA_JF-Kk5qEeCH5xjlbLumBIMVHtNhjfmqcNAWTQ8acSqxNpqsyEPNj36aC00_2vozZzQwFBwXUpwZs7bw3bYwneeZ04CS_Bguwz4OM98ZSz4-PMlmCP8YMkdlV6z2HnFmv9DEC1tHwQjIF3',
  couple:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuBpKph12n_kIEVpavwow2OnCh8HTVJFbCX02SOkubMyDB8cKl6N7g0QYDgli4lWE4iwuKpzMMyC3S_JPN6dDqBFbNcpKpZaQQ-I4hC_ZhvAXjuFvinjG3zlVQzQ4w91jno7aSIE43AcT4Ojb-PM_-SzUlZJB4F5_30jJg3L-ZGQu-7PrWVepeU2Gp6S6B8vRSgeSfYFJqKGj4Xa1njXHxGWUNw7Jo37xX2P4BZrR06t',
  message:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuDwYBbUITVFSZqrxaZla9Mn_wOuPF3eISXGNn3O25G9t_9NOjPdFaMlYxNckEvvKiVFuMqoAFvbDDHCQyfayRa_Es0hzXDbdki3bG6oWpQibQpQ-d6H91vkC3-UaCwx1wHM94121k8nIqcs5CmiapQW2iLFLY2MPEu2pqEaaFQjyHASKpdDAQlfut-Q6kbVOu-9ul6zs3r9EpvG0CWM2nSWyViEu77t0JvO5ARKcNHaG',
};

function currentDeviceInfo() {
    return {
      platform: Platform.OS,
      model: Device.modelName ?? '',
      brand: Device.brand ?? '',
      manufacturer: Device.manufacturer ?? '',
      osVersion: Device.osVersion ?? '',
    };
}

function GuestWelcomeOverlay({
  portal,
  onContinue,
}: {
  portal: InvitationPortal;
  onContinue: () => void;
}) {
  const entrance = useRef(new Animated.Value(0)).current;
  const firstName = portal.guest.fullName.trim().split(/\s+/)[0] || 'cher invité';
  const couple = [portal.wedding.brideName, portal.wedding.groomName].filter(Boolean).join(' et ');

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (!active) return;
        if (reduceMotion) {
          entrance.setValue(1);
          return;
        }
        Animated.spring(entrance, {
          toValue: 1,
          damping: 15,
          stiffness: 150,
          mass: 0.8,
          useNativeDriver: true,
        }).start();
      })
      .catch((error: unknown) => {
        console.error('Impossible de vérifier la préférence de mouvement réduit.', error);
        if (active) entrance.setValue(1);
      });
    return () => {
      active = false;
      entrance.stopAnimation();
    };
  }, [entrance]);

  const translateY = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [24, 0],
  });

  return (
    <Modal
      animationType="fade"
      onRequestClose={onContinue}
      transparent
      visible
    >
      <View style={guestWelcomeStyles.backdrop}>
        <Animated.View
          accessibilityViewIsModal
          style={[
            guestWelcomeStyles.card,
            { opacity: entrance, transform: [{ translateY }] },
          ]}
        >
          <View style={guestWelcomeStyles.flower}>
            <Ionicons name="sparkles" size={31} color={colors.primary} />
          </View>
          <Text style={guestWelcomeStyles.eyebrow}>UNE JOURNÉE À CÉLÉBRER</Text>
          <Text style={guestWelcomeStyles.title}>Bienvenue, {firstName} !</Text>
          <Text style={guestWelcomeStyles.weddingName}>{portal.wedding.name}</Text>
          <Text style={guestWelcomeStyles.message}>
            {couple
              ? `Nous sommes heureux de vous accueillir pour célébrer le mariage de ${couple}.`
              : 'Nous sommes heureux de partager cette belle journée avec vous.'}
            {'\n\n'}
            Retrouvez ici votre invitation et les informations utiles pour profiter pleinement de la fête.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onContinue}
            style={guestWelcomeStyles.button}
          >
            <Text style={guestWelcomeStyles.buttonText}>Découvrir mon espace</Text>
            <Ionicons name="arrow-forward" size={17} color={colors.white} />
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const menuOptions = [
  {
    id: 'beef',
    title: 'Plat au bœuf',
    detail: '',
  },
  {
    id: 'fish',
    title: 'Plat de poisson',
    detail: '',
  },
  {
    id: 'vegetarian',
    title: 'Plat végétarien',
    detail: '',
  },
] as const;

const vendors = [
  {
    category: 'LIEU & RÉCEPTION',
    name: 'Domaine de Valbonne',
    amount: '8 500 €',
    paid: '4 000 €',
    remaining: '4 500 €',
    status: 'Contrat signé',
    progress: 47,
    image: photos.invitation,
  },
  {
    category: 'TRAITEUR & BOISSONS',
    name: 'Maison Nans',
    amount: '6 200 €',
    paid: '3 000 €',
    remaining: '3 200 €',
    status: 'Dégustation : 12 mai',
    progress: 48,
    image: photos.couple,
  },
  {
    category: 'PHOTOGRAPHE & VIDÉO',
    name: 'Studio Lumière',
    amount: '2 400 €',
    paid: '840 €',
    remaining: '1 560 €',
    status: 'Devis validé',
    progress: 35,
    image: photos.message,
  },
  {
    category: 'PAPETERIE & WEB',
    name: 'Atelier Nuptial',
    amount: '350 €',
    paid: '350 €',
    remaining: '0 €',
    status: 'Pack Signature intégré',
    progress: 100,
    image: '',
  },
  {
    category: 'MUSIQUE & DJ',
    name: 'Acoustic Duo',
    amount: '1 000 €',
    paid: '0 €',
    remaining: '1 000 €',
    status: 'En attente de contrat',
    progress: 0,
    image: '',
  },
];

function Icon({
  name,
  size = 20,
  color = colors.primary,
}: {
  name: ComponentProps<typeof Ionicons>['name'];
  size?: number;
  color?: string;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}

function BodyText({
  children,
  style,
  ...props
}: ComponentProps<typeof Text>) {
  return (
    <Text {...props} style={[styles.body, style]}>
      {children}
    </Text>
  );
}

function Heading({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.heading, style]}>{children}</Text>;
}

function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function SectionTitle({
  icon,
  children,
  style,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionTitle, style]}>
      <Icon name={icon} />
      <Heading style={styles.sectionHeading}>{children}</Heading>
    </View>
  );
}

function PrimaryButton({
  label,
  icon,
  onPress,
  style,
  disabled = false,
}: {
  label: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        (pressed || disabled) && styles.pressed,
        style,
      ]}
    >
      {icon ? <Icon name={icon} color={colors.white} size={18} /> : null}
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

function Pill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}
    >
      <Text style={[styles.pillText, active && styles.pillTextActive]}>{label}</Text>
    </Pressable>
  );
}

function AdminHeader({
  title,
  onBack,
  onLogout,
}: {
  title: string;
  onBack?: () => void;
  onLogout?: () => void;
}) {
  return (
    <View style={styles.adminHeader}>
      {onBack ? (
        <Pressable
          accessibilityLabel="Retour"
          accessibilityRole="button"
          onPress={onBack}
          style={styles.headerIcon}
        >
          <Icon name="arrow-back" size={23} color={colors.muted} />
        </Pressable>
      ) : (
        <View style={styles.headerIcon} />
      )}
      <View style={styles.headerTitles}>
        <Text style={styles.eyebrow}>ATELIER NUPTIAL</Text>
        <Heading style={styles.adminTitle}>{title}</Heading>
      </View>
      {onLogout ? (
        <Pressable
          accessibilityLabel="Se déconnecter"
          accessibilityRole="button"
          onPress={onLogout}
          style={styles.headerIcon}
        >
          <Icon name="log-out-outline" size={20} color={colors.muted} />
        </Pressable>
      ) : (
        <View style={styles.headerIcon} />
      )}
    </View>
  );
}

function BottomNav({
  screen,
  onNavigate,
  onStudioTab,
  studioTab,
}: {
  screen: Screen;
  onNavigate: (screen: Screen) => void;
  onStudioTab: (tab: StudioTab) => void;
  studioTab: StudioTab;
}) {
  const items: {
    label: string;
    icon: ComponentProps<typeof Ionicons>['name'];
    screen: Screen;
    studioTab?: StudioTab;
  }[] = [
    { label: 'Accueil', icon: 'home-outline', screen: 'home' },
    { label: 'Modèles', icon: 'albums-outline', screen: 'studio', studioTab: 'assets' },
    { label: 'Éditeur', icon: 'color-palette-outline', screen: 'studio', studioTab: 'editor' },
    { label: 'Invités', icon: 'people-outline', screen: 'guests' },
    { label: 'Services', icon: 'briefcase-outline', screen: 'services' },
    { label: 'Budget', icon: 'wallet-outline', screen: 'budget' },
  ];

  return (
    <View style={styles.bottomNav}>
      {items.map((item) => {
        const active =
          item.screen === screen &&
          (item.screen !== 'studio' || item.studioTab === studioTab);
        return (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (item.studioTab) onStudioTab(item.studioTab);
              onNavigate(item.screen);
            }}
            style={styles.navItem}
          >
            <Icon
              name={item.icon}
              size={20}
              color={active ? colors.primary : colors.muted}
            />
            <Text style={[styles.navLabel, active && styles.navLabelActive]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function InvitationScreen({
  portal,
  accessToken,
  onSubmit,
  onLogout,
  onOpenSettings,
  onBackToWorkspace,
  saving,
  error,
}: {
  portal: InvitationPortal;
  accessToken: string;
  onSubmit: (response: RsvpSubmission) => void;
  onLogout: () => void;
  onOpenSettings: () => void;
  onBackToWorkspace?: () => void;
  saving: boolean;
  error: string;
}) {
  const { t } = useAppPreferences();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [attending, setAttending] = useState<boolean | null>(portal.guest.attending);
  const [declineReason, setDeclineReason] = useState(portal.guest.rsvpDeclineReason);
  const [selectedMenu, setSelectedMenu] = useState<(typeof menuOptions)[number]['id']>(
    portal.guest.mealChoice ?? 'beef',
  );
  const [dietaryNotes, setDietaryNotes] = useState(portal.guest.dietaryNotes);
  const [song, setSong] = useState(portal.guest.songRequest);
  const [drinkQuantities, setDrinkQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(
      portal.beverageOptions.map((option) => [option.id, option.selectedQuantity]),
    ),
  );
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const sectionOffsets = useRef<Record<string, number>>({});
  const decisionDeadline = portal.guest.rsvpDecisionDeadlineAt
    ? Date.parse(portal.guest.rsvpDecisionDeadlineAt)
    : Number.NaN;
  const decisionLocked = portal.guest.attending === false
    && Number.isFinite(decisionDeadline)
    && decisionDeadline <= Date.now();
  const eventDate = portal.wedding.eventDate
    ? new Date(`${portal.wedding.eventDate}T00:00:00`)
    : null;

  const sendRsvp = () => {
    if (attending === null || decisionLocked || (!attending && !declineReason.trim())) return;
    onSubmit({
      attending,
      brunchAttending: portal.guest.brunchAttending,
      mealChoice: selectedMenu,
      dietaryNotes,
      songRequest: song,
      declineReason: attending ? '' : declineReason.trim(),
      beverages: Object.entries(drinkQuantities)
        .filter(([, quantity]) => quantity > 0)
        .map(([beverageOptionId, quantity]) => ({ beverageOptionId, quantity })),
    });
  };

  const navigateTo = (section: string) => {
    setDrawerOpen(false);
    scrollRef.current?.scrollTo({ y: sectionOffsets.current[section] ?? 0, animated: true });
  };

  const tableLabel = portal.guest.tableName
    || (portal.guest.tableNumber ? `Table ${portal.guest.tableNumber}` : 'À attribuer');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemeStatusBar />
      <View style={styles.guestTopbar}>
        <Pressable
          accessibilityLabel="Ouvrir le menu invité"
          accessibilityRole="button"
          accessibilityState={{ expanded: drawerOpen }}
          onPress={() => setDrawerOpen(true)}
          style={styles.guestMenuButton}
        >
          <Ionicons name="menu-outline" size={24} color={colors.ink} />
        </Pressable>
        <View style={styles.guestBrand}>
          <Text style={styles.guestBrandName}>Wednora</Text>
          <Text style={styles.guestBrandCaption}>ESPACE INVITÉ</Text>
        </View>
        <View style={styles.guestActions}>
          <Pressable accessibilityLabel={t('Paramètres')} accessibilityRole="button" onPress={onOpenSettings} style={styles.guestMenuButton}>
            <Ionicons name="settings-outline" size={21} color={colors.primary} />
          </Pressable>
          <Pressable accessibilityLabel="Quitter l’invitation" accessibilityRole="button" onPress={onLogout} style={styles.guestMenuButton}>
            <Ionicons name="log-out-outline" size={21} color={colors.primary} />
          </Pressable>
        </View>
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.invitationContent}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
      >
        <View
          onLayout={(event) => { sectionOffsets.current.home = event.nativeEvent.layout.y }}
          style={styles.invitationHeader}
        >
          <Text style={styles.eyebrow}>VOTRE INVITATION</Text>
          <Heading style={styles.coupleTitle}>{portal.wedding.name}</Heading>
          {[portal.wedding.brideName, portal.wedding.groomName].filter(Boolean).length ? (
            <BodyText style={styles.eventMeta}>
              {[portal.wedding.brideName, portal.wedding.groomName].filter(Boolean).join(' & ')}
            </BodyText>
          ) : null}
          {eventDate && !Number.isNaN(eventDate.getTime()) ? (
            <BodyText style={styles.eventMeta}>
              {eventDate.toLocaleDateString(getRuntimeLocale(), {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              {portal.wedding.eventTime ? ` · ${portal.wedding.eventTime}` : ''}
            </BodyText>
          ) : null}
          <Card style={styles.greetingCard}>
            <Heading style={styles.greetingTitle}>Bonjour {portal.guest.fullName},</Heading>
            <BodyText style={styles.mutedText}>
              {portal.guest.attending === true
                ? 'Votre présence est confirmée.'
                : portal.guest.attending === false
                  ? 'Votre réponse est enregistrée comme un refus.'
                  : 'Consultez les informations des mariés et envoyez votre réponse.'}
            </BodyText>
            <BodyText style={styles.ticketMeta}>Placement : {tableLabel}</BodyText>
          </Card>
        </View>

        <AdminAnnouncements accessToken={accessToken} />

        <View onLayout={(event) => { sectionOffsets.current.rsvp = event.nativeEvent.layout.y }}>
          <SectionTitle icon="create-outline">Votre réponse</SectionTitle>
          <Card>
            <BodyText style={styles.question}>Serez-vous présent au mariage ?</BodyText>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: attending === true }}
              disabled={decisionLocked || saving}
              onPress={() => setAttending(true)}
              style={[styles.choiceButton, attending === true && styles.choiceButtonActive]}
            >
              <Text style={[styles.choiceText, attending === true && styles.choiceTextActive]}>
                Accepter l’invitation
              </Text>
              <Ionicons name="checkmark-circle-outline" color={attending === true ? colors.white : colors.outline} />
            </Pressable>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: attending === false }}
              disabled={decisionLocked || saving}
              onPress={() => setAttending(false)}
              style={[styles.choiceButton, attending === false && styles.choiceButtonActive]}
            >
              <Text style={[styles.choiceText, attending === false && styles.choiceTextActive]}>
                Décliner l’invitation
              </Text>
              <Ionicons name="close-circle-outline" color={attending === false ? colors.white : colors.outline} />
            </Pressable>
            {decisionLocked ? (
              <BodyText style={styles.deadlineText}>Le délai de trois jours est écoulé. Votre refus est définitif.</BodyText>
            ) : portal.guest.attending === false && Number.isFinite(decisionDeadline) ? (
              <BodyText style={styles.deadlineText}>
                Vous pouvez modifier votre refus jusqu’au {new Date(decisionDeadline).toLocaleString(getRuntimeLocale())}.
              </BodyText>
            ) : null}
            {attending === false && !decisionLocked ? (
              <>
                <BodyText style={styles.inputLabel}>Motif du refus (obligatoire, 1 000 caractères maximum)</BodyText>
                <TextInput
                  accessibilityLabel="Motif du refus"
                  maxLength={1000}
                  multiline
                  onChangeText={setDeclineReason}
                  placeholder="Indiquez votre motif aux mariés."
                  placeholderTextColor={colors.outline}
                  style={styles.notesInput}
                  value={declineReason}
                />
                <Text style={styles.mutedSmall}>{declineReason.length}/1000</Text>
              </>
            ) : null}
          </Card>
        </View>

        {attending === true ? (
          <>
            <Card>
              <BodyText style={styles.question}>Choisissez votre repas</BodyText>
              <View style={styles.menuList}>
                {menuOptions.map((option) => {
                  const selected = selectedMenu === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedMenu(option.id)}
                      style={[styles.menuOption, selected && styles.menuOptionSelected]}
                    >
                      <View style={[styles.radio, selected && styles.radioSelected]}>
                        {selected ? <View style={styles.radioDot} /> : null}
                      </View>
                      <View style={styles.flexOne}>
                        <BodyText style={styles.menuTitle}>{option.title}</BodyText>
                        {option.detail ? <BodyText style={styles.mutedSmall}>{option.detail}</BodyText> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <BodyText style={styles.inputLabel}>Intolérances ou régimes particuliers</BodyText>
              <TextInput
                accessibilityLabel="Intolérances ou régimes particuliers"
                multiline
                onChangeText={setDietaryNotes}
                placeholder="Ex : sans gluten, allergie aux arachides…"
                placeholderTextColor={colors.outline}
                style={styles.notesInput}
                value={dietaryNotes}
              />
            </Card>

            <Card>
              <BodyText style={styles.question}>Boissons proposées</BodyText>
              <BodyText style={styles.mutedText}>
                Choisissez vos boissons selon le stock disponible pour votre mariage.
              </BodyText>
              {portal.beverageOptions.length ? (
                portal.beverageOptions.map((option) => {
                  const quantity = drinkQuantities[option.id] ?? 0;
                  const unavailable = option.availableQuantity === 0;
                  return (
                    <View key={option.id} style={styles.beverageRow}>
                      <View style={styles.flexOne}>
                        <BodyText style={styles.menuTitle}>{option.name}</BodyText>
                        <BodyText style={styles.mutedSmall}>
                          {unavailable
                            ? 'Épuisé'
                            : `${option.availableQuantity} disponible(s)`}
                        </BodyText>
                      </View>
                      <View style={styles.quantityControl}>
                        <Pressable
                          accessibilityLabel={`Retirer une portion de ${option.name}`}
                          accessibilityRole="button"
                          disabled={quantity === 0}
                          onPress={() =>
                            setDrinkQuantities((current) => ({
                              ...current,
                              [option.id]: Math.max(0, quantity - 1),
                            }))
                          }
                          style={[styles.quantityButton, quantity === 0 && styles.quantityDisabled]}
                        >
                          <Text style={styles.quantityButtonText}>−</Text>
                        </Pressable>
                        <Text style={styles.quantityValue}>{quantity}</Text>
                        <Pressable
                          accessibilityLabel={`Ajouter une portion de ${option.name}`}
                          accessibilityRole="button"
                          disabled={unavailable || quantity >= option.availableQuantity}
                          onPress={() =>
                            setDrinkQuantities((current) => ({
                              ...current,
                              [option.id]: Math.min(option.availableQuantity, quantity + 1),
                            }))
                          }
                          style={[
                            styles.quantityButton,
                            (unavailable || quantity >= option.availableQuantity) &&
                              styles.quantityDisabled,
                          ]}
                        >
                          <Text style={styles.quantityButtonText}>+</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              ) : (
                <BodyText style={styles.mutedText}>Les boissons ne sont pas encore configurées.</BodyText>
              )}
            </Card>

            <Card>
              <View style={styles.inlineHeading}>
                <Icon name="musical-notes-outline" size={18} />
                <BodyText style={styles.question}>Votre demande musicale</BodyText>
              </View>
              <BodyText style={styles.mutedText}>
                Facultatif
              </BodyText>
              <View style={styles.inputWithIcon}>
                <Icon name="musical-note-outline" size={17} color={colors.outline} />
                <TextInput
                  accessibilityLabel="Titre et artiste de la chanson"
                  onChangeText={setSong}
                  placeholder="Titre & artiste (ex. ABBA - Gimme!)"
                  placeholderTextColor={colors.outline}
                  style={styles.songInput}
                  value={song}
                />
              </View>
            </Card>
          </>
        ) : attending === false && portal.guest.attending === false && portal.guest.rsvpDeclineReason ? (
          <Card>
            <BodyText style={styles.question}>Motif déjà envoyé</BodyText>
            <BodyText style={styles.mutedText}>{portal.guest.rsvpDeclineReason}</BodyText>
          </Card>
        ) : null}

        <View onLayout={(event) => { sectionOffsets.current.venue = event.nativeEvent.layout.y }}>
          <SectionTitle icon="compass-outline">Lieu et informations pratiques</SectionTitle>
          {portal.wedding.venue || portal.wedding.address ? (
            <VenueMapCard
              venue={portal.wedding.venue}
              address={portal.wedding.address}
              latitude={portal.wedding.venueLatitude}
              longitude={portal.wedding.venueLongitude}
            />
          ) : (
            <Card><BodyText style={styles.mutedText}>Les mariés n’ont pas encore renseigné le lieu.</BodyText></Card>
          )}
          {portal.wedding.dressCode ? (
            <Card style={styles.dressCode}>
              <BodyText style={styles.question}>Code vestimentaire</BodyText>
              <BodyText style={styles.mutedText}>{portal.wedding.dressCode}</BodyText>
            </Card>
          ) : null}
          {portal.wedding.transport ? (
            <Card style={styles.infoCard}>
              <BodyText style={styles.question}>Transport</BodyText>
              <BodyText style={styles.mutedText}>{portal.wedding.transport}</BodyText>
            </Card>
          ) : null}
        </View>

        <View onLayout={(event) => { sectionOffsets.current.ticket = event.nativeEvent.layout.y }}>
          <Card style={styles.ticketCard}>
          <SectionTitle icon="qr-code-outline">Votre QR code d’accès</SectionTitle>
          <Text style={styles.ticketNote}>
            Présentez ce code à l’entrée. Le personnel verra votre nom, votre placement, votre présence et votre repas.
          </Text>
          <Image
            accessibilityLabel="QR code personnel d’accès au mariage"
            source={{ uri: portal.ticket.qrDataUrl }}
            style={styles.ticketQr}
          />
          <Text style={styles.ticketCodeLabel}>Code manuel si le QR ne fonctionne pas</Text>
          <Text selectable style={styles.ticketCode}>{portal.ticket.checkInCode}</Text>
          <Heading style={styles.ticketName}>{portal.guest.fullName}</Heading>
          <Text style={styles.ticketMeta}>Placement : {tableLabel}</Text>
          <Text style={styles.ticketMeta}>
            Repas : {portal.guest.attending === true
              ? menuOptions.find((option) => option.id === portal.guest.mealChoice)?.title ?? 'À choisir'
              : portal.guest.attending === false ? 'Présence déclinée' : 'À confirmer'}
          </Text>
          <Text style={styles.ticketMeta}>
            Boissons : {portal.beverageOptions
              .filter((option) => option.selectedQuantity > 0)
              .map((option) => `${option.name}${option.selectedQuantity > 1 ? ` ×${option.selectedQuantity}` : ''}`)
              .join(', ') || 'Aucune boisson choisie'}
          </Text>
          {portal.guest.dietaryNotes ? (
            <Text style={styles.ticketMeta}>Note alimentaire : {portal.guest.dietaryNotes}</Text>
          ) : null}
          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(portal.ticket.lookupPath).catch((openError) => {
              Alert.alert('Page QR indisponible', errorMessage(openError));
            })}
            style={styles.ticketPageButton}
          >
            <Text style={styles.ticketPageButtonText}>Ouvrir ma page d’accueil QR</Text>
          </Pressable>
          </Card>
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.rsvpError}>{error}</Text> : null}
        <PrimaryButton
          icon="heart-outline"
          label={saving
            ? 'Enregistrement…'
            : decisionLocked
              ? 'Réponse verrouillée'
              : attending === null
                ? 'Choisissez accepter ou décliner'
                : attending ? 'Confirmer ma présence' : 'Envoyer mon refus'}
          onPress={sendRsvp}
          disabled={saving || decisionLocked || attending === null || (attending === false && !declineReason.trim())}
          style={styles.submitButton}
        />
        <BodyText style={styles.syncNote}>Votre réponse est synchronisée avec les mariés en temps réel.</BodyText>
      </ScrollView>
      {drawerOpen ? (
        <View style={styles.guestDrawerLayer}>
          <Pressable accessibilityLabel="Fermer le menu" accessibilityRole="button" onPress={() => setDrawerOpen(false)} style={styles.guestDrawerScrim} />
          <View style={styles.guestDrawer}>
            <View style={styles.guestDrawerHeader}>
              <View>
                <Text style={styles.guestDrawerBrand}>Wednora</Text>
                <Text style={styles.guestDrawerCaption}>VOTRE ESPACE INVITÉ</Text>
              </View>
              <Pressable accessibilityLabel="Fermer le menu" accessibilityRole="button" onPress={() => setDrawerOpen(false)}>
                <Ionicons name="close" size={24} color={colors.white} />
              </Pressable>
            </View>
            <GuestDrawerAction icon="home-outline" label="Mon invitation" onPress={() => navigateTo('home')} />
            <GuestDrawerAction icon="checkmark-circle-outline" label="Ma réponse RSVP" onPress={() => navigateTo('rsvp')} />
            <GuestDrawerAction icon="location-outline" label="Lieu du mariage" onPress={() => navigateTo('venue')} />
            <GuestDrawerAction icon="qr-code-outline" label="Mon QR code" onPress={() => navigateTo('ticket')} />
            {onBackToWorkspace ? (
              <GuestDrawerAction icon="people-circle-outline" label="Espace délégué" onPress={() => {
                setDrawerOpen(false);
                onBackToWorkspace();
              }} />
            ) : null}
            <GuestDrawerAction icon="settings-outline" label="Paramètres" onPress={() => {
              setDrawerOpen(false);
              onOpenSettings();
            }} />
            <View style={styles.guestDrawerDivider} />
            <GuestDrawerAction icon="log-out-outline" label="Quitter" onPress={onLogout} />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function GuestDrawerAction({
  icon,
  label,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.guestDrawerAction}>
      <Ionicons name={icon} size={19} color="#F1C28E" />
      <Text style={styles.guestDrawerActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="#DCE5EB" />
    </Pressable>
  );
}

function BudgetScreen({
  onNavigate,
  onStudioTab,
  onLogout,
}: {
  onNavigate: (screen: Screen) => void;
  onStudioTab: (tab: StudioTab) => void;
  onLogout: () => void;
}) {
  const [budgetTab, setBudgetTab] = useState<'expenses' | 'calendar'>('expenses');

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemeStatusBar />
      <AdminHeader title="Budget & Prestataires" onLogout={onLogout} />
      <ScrollView contentContainerStyle={styles.adminContent}>
        <Card style={styles.budgetSummary}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.eyebrow}>ENVELOPPE MARIAGE</Text>
              <Heading style={styles.budgetTotal}>25 000 €</Heading>
            </View>
            <View style={styles.sageBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.sageBadgeText}>Reste 6 550 €</Text>
            </View>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressPaid, { width: '44.8%' }]} />
            <View style={[styles.progressDue, { width: '29%' }]} />
          </View>
          <View style={styles.budgetLegend}>
            <BudgetLegend label="Payé" amount="11 200 €" note="44,8%" color={colors.sage} />
            <BudgetLegend label="À régler" amount="7 250 €" note="Engagé" color={colors.rose} />
            <BudgetLegend label="Libre" amount="6 550 €" note="26,2%" color={colors.outlineSoft} />
          </View>
          <View style={styles.engagedRow}>
            <BodyText style={styles.mutedText}>◉  Total engagé</BodyText>
            <BodyText style={styles.primaryText}>18 450 € (73,8%)</BodyText>
          </View>
        </Card>

        <Card style={styles.deadlineCard}>
          <View style={styles.deadlineIcon}>
            <Icon name="notifications-outline" color={colors.primary} />
          </View>
          <View style={styles.flexOne}>
            <View style={styles.rowBetween}>
              <Text style={styles.eyebrow}>PROCHAINE ÉCHÉANCE</Text>
              <Text style={styles.deadlineBadge}>J-82</Text>
            </View>
            <Heading style={styles.cardHeading}>Traiteur : Solde 3 200 €</Heading>
            <BodyText style={styles.mutedText}>
              À régler avant le 1er août 2025 selon l’échéancier convenu.
            </BodyText>
          </View>
        </Card>

        <View style={styles.segmented}>
          <Pill
            label="Postes de dépenses (5)"
            active={budgetTab === 'expenses'}
            onPress={() => setBudgetTab('expenses')}
          />
          <Pill
            label="Calendrier paiements"
            active={budgetTab === 'calendar'}
            onPress={() => setBudgetTab('calendar')}
          />
        </View>

        {budgetTab === 'expenses' ? (
          <View style={styles.stack}>
            {vendors.map((vendor) => (
              <VendorCard key={vendor.name} vendor={vendor} />
            ))}
          </View>
        ) : (
          <View style={styles.stack}>
            <PaymentRow date="1er août 2025" name="Solde traiteur • Maison Nans" amount="3 200 €" />
            <PaymentRow date="15 septembre 2025" name="Échéance finale • Domaine de Valbonne" amount="4 500 €" />
            <PaymentRow date="J-7" name="Solde photographe • Studio Lumière" amount="1 560 €" />
          </View>
        )}

        <PrimaryButton
          icon="add-circle-outline"
          label="Ajouter une dépense / Prestataire"
          onPress={() => Alert.alert('Nouvelle dépense', 'Le formulaire de création sera bientôt disponible.')}
          style={styles.addButton}
        />
        <View style={styles.exportRow}>
          <Pill label="Exporter bilan CSV" active={false} onPress={() => Alert.alert('Export CSV', 'Votre bilan est prêt à être exporté.')} />
          <Pill label="Dossier PDF" active={false} onPress={() => Alert.alert('Dossier PDF', 'Votre dossier sera bientôt disponible.')} />
        </View>
      </ScrollView>
      <BottomNav
        screen="budget"
        onNavigate={onNavigate}
        onStudioTab={onStudioTab}
        studioTab="editor"
      />
    </SafeAreaView>
  );
}

function BudgetLegend({
  label,
  amount,
  note,
  color,
}: {
  label: string;
  amount: string;
  note: string;
  color: string;
}) {
  return (
    <View style={styles.legendColumn}>
      <View style={styles.legendLabel}>
        <View style={[styles.legendDot, { backgroundColor: color }]} />
        <BodyText style={styles.mutedSmall}>{label}</BodyText>
      </View>
      <BodyText style={styles.legendAmount}>{amount}</BodyText>
      <BodyText style={styles.mutedSmall}>{note}</BodyText>
    </View>
  );
}

function VendorCard({
  vendor,
}: {
  vendor: (typeof vendors)[number];
}) {
  return (
    <Card>
      <View style={styles.rowBetween}>
        <View style={styles.vendorInfo}>
          {vendor.image ? (
            <Image source={{ uri: vendor.image }} style={styles.vendorImage} />
          ) : (
            <View style={styles.vendorImagePlaceholder}>
              <Icon name="mail-outline" size={19} />
            </View>
          )}
          <View style={styles.flexOne}>
            <Text style={styles.eyebrow}>{vendor.category}</Text>
            <Heading style={styles.vendorName}>{vendor.name}</Heading>
          </View>
        </View>
        <Heading style={styles.vendorAmount}>{vendor.amount}</Heading>
      </View>
      <View style={styles.rowBetween}>
        <View style={styles.statusBadge}>
          <Icon
            name={vendor.progress === 100 ? 'checkmark-circle-outline' : 'ellipse-outline'}
            size={14}
            color={colors.sage}
          />
          <Text style={styles.statusText}>{vendor.status}</Text>
        </View>
        <BodyText style={styles.mutedSmall}>Acompte versé : {vendor.paid}</BodyText>
      </View>
      <View style={styles.vendorProgress}>
        <View style={[styles.vendorProgressValue, { width: `${vendor.progress}%` }]} />
      </View>
      <View style={styles.rowBetween}>
        <BodyText style={styles.mutedSmall}>Solde restant : {vendor.remaining}</BodyText>
        <BodyText style={styles.mutedSmall}>
          {vendor.progress === 100 ? 'Réglé (100%)' : vendor.progress === 0 ? 'Relancer' : 'Échéance à venir'}
        </BodyText>
      </View>
    </Card>
  );
}

function PaymentRow({ date, name, amount }: { date: string; name: string; amount: string }) {
  return (
    <Card style={styles.paymentRow}>
      <View style={styles.paymentTimeline}>
        <View style={styles.paymentDot} />
        <View style={styles.flexOne}>
          <Text style={styles.eyebrow}>{date}</Text>
          <Heading style={styles.cardHeading}>{name}</Heading>
        </View>
      </View>
      <Heading style={styles.vendorAmount}>{amount}</Heading>
    </Card>
  );
}

function StudioScreen({
  onNavigate,
  studioTab,
  onStudioTab,
  onLogout,
  weddingId,
  accessToken,
}: {
  onNavigate: (screen: Screen) => void;
  studioTab: StudioTab;
  onStudioTab: (tab: StudioTab) => void;
  onLogout: () => void;
  weddingId: string;
  accessToken: string;
}) {
  const [templates, setTemplates] = useState<StudioTemplate[]>([]);
  const [templateSlug, setTemplateSlug] = useState('sauge-venitienne');
  const [project, setProject] = useState<StudioProject | null>(null);
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [activeZone, setActiveZone] = useState<StudioDocument['activeZone']>('Photo');
  const [names, setNames] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [photoFilter, setPhotoFilter] = useState(false);
  const [newBadge, setNewBadge] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetUrl, setAssetUrl] = useState('');
  const [assetType, setAssetType] = useState<StudioAsset['assetType']>('photo');
  const [studioLoading, setStudioLoading] = useState(true);
  const [studioSaving, setStudioSaving] = useState(false);
  const [studioError, setStudioError] = useState('');
  const [studioNotice, setStudioNotice] = useState('');

  const loadStudio = useCallback(async () => {
    setStudioLoading(true);
    setStudioError('');
    try {
      const [templateResult, projectResult, assetResult] = await Promise.all([
        apiRequest<{ templates: StudioTemplate[] }>('/api/studio/templates', { token: accessToken }),
        apiRequest<{ project: StudioProject }>(`/api/weddings/${weddingId}/studio`, { token: accessToken }),
        apiRequest<{ assets: StudioAsset[] }>(`/api/weddings/${weddingId}/studio/assets`, { token: accessToken }),
      ]);
      const currentProject = projectResult.project;
      setTemplates(templateResult.templates);
      setProject(currentProject);
      setAssets(assetResult.assets);
      setTemplateSlug(currentProject.templateSlug);
      setActiveZone(currentProject.document.activeZone);
      setNames(currentProject.document.names);
      setEventDate(currentProject.document.eventDate);
      setPhotoFilter(currentProject.document.photoFilter);
      setNewBadge(currentProject.document.newBadge);
    } catch (requestError) {
      setStudioError(errorMessage(requestError));
    } finally {
      setStudioLoading(false);
    }
  }, [accessToken, weddingId]);

  useEffect(() => {
    void loadStudio();
  }, [loadStudio]);

  const saveStudio = async (isPublished = project?.isPublished ?? false) => {
    setStudioSaving(true);
    setStudioError('');
    setStudioNotice('');
    try {
      const result = await apiRequest<{ project: StudioProject }>(
        `/api/weddings/${weddingId}/studio`,
        {
          method: 'PUT',
          token: accessToken,
          body: {
            templateSlug,
            document: { names, eventDate, activeZone, photoFilter, newBadge },
            isPublished,
          },
        },
      );
      setProject(result.project);
      setStudioNotice(isPublished ? 'Votre modèle est publié.' : 'Votre modèle a été enregistré.');
    } catch (requestError) {
      setStudioError(errorMessage(requestError));
    } finally {
      setStudioSaving(false);
    }
  };

  const addStudioAsset = async () => {
    if (!assetName.trim() || !assetUrl.trim()) {
      setStudioError('Saisissez le nom et l’adresse HTTPS de la ressource.');
      return;
    }
    setStudioSaving(true);
    setStudioError('');
    setStudioNotice('');
    try {
      await apiRequest(`/api/weddings/${weddingId}/studio/assets`, {
        method: 'POST',
        token: accessToken,
        body: { name: assetName.trim(), assetType, assetUrl: assetUrl.trim() },
      });
      setAssetName('');
      setAssetUrl('');
      await loadStudio();
    } catch (requestError) {
      setStudioError(errorMessage(requestError));
    } finally {
      setStudioSaving(false);
    }
  };

  const deleteStudioAsset = async (assetId: string) => {
    setStudioSaving(true);
    setStudioError('');
    try {
      await apiRequest(`/api/weddings/${weddingId}/studio/assets/${assetId}`, {
        method: 'DELETE',
        token: accessToken,
      });
      await loadStudio();
    } catch (requestError) {
      setStudioError(errorMessage(requestError));
    } finally {
      setStudioSaving(false);
    }
  };

  const currentTemplate = templates.find((template) => template.slug === templateSlug);
  const activeTemplates = templates.filter((template) => template.isActive);
  const templatePalette = Array.isArray(currentTemplate?.definition.palette)
    ? currentTemplate.definition.palette
    : [];
  const templatePrimary = typeof templatePalette[0] === 'string'
    && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(templatePalette[0])
    ? templatePalette[0]
    : colors.primary;
  const templateBackground = typeof templatePalette[1] === 'string'
    && /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(templatePalette[1])
    ? templatePalette[1]
    : colors.white;
  const configuredRatio = currentTemplate?.definition.ratio;
  const templateRatio = configuredRatio === '4:3' || configuredRatio === '16:9'
    ? configuredRatio
    : '1:1';
  const [ratioWidth, ratioHeight] = templateRatio.split(':').map(Number);
  const templateAspectRatio = ratioWidth / ratioHeight;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemeStatusBar />
      <AdminHeader title="Studio Admin Modèles" onBack={() => onNavigate('home')} onLogout={onLogout} />
      <ScrollView contentContainerStyle={styles.adminContent} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <View style={styles.sageBadge}>
              <View style={styles.statusDot} />
              <Text style={styles.sageBadgeText}>Supabase</Text>
            </View>
            <Text style={styles.studioBadge}>Mon studio</Text>
          </View>
          <BodyText style={styles.sageText}>{studioLoading ? 'Chargement…' : 'Données synchronisées'}</BodyText>
        </View>
        {studioError ? <Text accessibilityRole="alert" style={styles.rsvpError}>{studioError}</Text> : null}
        {studioNotice ? <Text style={styles.sageBadgeText}>{studioNotice}</Text> : null}
        {studioLoading ? <Text style={styles.mutedSmall}>Chargement des données du studio…</Text> : null}
        <View style={styles.rowBetween}>
          <Heading style={styles.sectionHeading}>Studio de Modèles</Heading>
          <Text style={styles.eyebrow}>VOTRE MARIAGE</Text>
        </View>
        <View style={styles.segmented}>
          <Pill label="Éditeur de zones" active={studioTab === 'editor'} onPress={() => onStudioTab('editor')} />
          <Pill label="Assets" active={studioTab === 'assets'} onPress={() => onStudioTab('assets')} />
          <Pill label={`Modèles (${activeTemplates.length})`} active={studioTab === 'published'} onPress={() => onStudioTab('published')} />
        </View>

        {studioTab === 'editor' ? (
          <>
            <Card style={styles.canvasOuter}>
              <View style={styles.rowBetween}>
                <BodyText style={styles.question}>Gabarit : {currentTemplate?.name ?? 'Choisissez un modèle'}</BodyText>
                <Text style={styles.versionBadge}>{currentTemplate ? `v${currentTemplate.version}` : '—'}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                {activeTemplates.map((template) => (
                  <Pill
                    key={template.slug}
                    label={template.name}
                    active={template.slug === templateSlug}
                    onPress={() => setTemplateSlug(template.slug)}
                  />
                ))}
              </ScrollView>
              {!activeTemplates.length ? <BodyText style={styles.mutedSmall}>Aucun modèle n’est actuellement publié.</BodyText> : null}
              <View style={[styles.canvas, { backgroundColor: templateBackground }]}>
                <View style={[styles.canvasAccent, { backgroundColor: templatePrimary }]} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveZone('Photo')}
                  style={[styles.canvasPhotoWrap, { aspectRatio: templateAspectRatio, borderColor: templatePrimary }]}
                >
                  <Image source={{ uri: photos.couple }} style={styles.canvasPhoto} />
                  <Text style={styles.zoneTag}>Zone 1 • Photo</Text>
                </Pressable>
                <View style={[styles.canvasSeal, { backgroundColor: templatePrimary }]}>
                  <Icon name="play" size={17} color={colors.roseLight} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveZone('Noms')}
                  style={styles.canvasNames}
                >
                  <Text style={[styles.zoneEyebrow, { color: templatePrimary }]}>[ZONE 2 - TITRE]</Text>
                  <Heading style={[styles.previewNames, { color: templatePrimary }]}>{names}</Heading>
                </Pressable>
                <Text style={styles.floralDivider}>—  ❀  —</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setActiveZone('Date')}
                  style={styles.canvasDate}
                >
                  <Text style={[styles.zoneEyebrow, { color: templatePrimary }]}>[ZONE 3 - MÉTADONNÉES]</Text>
                  <BodyText style={styles.dateText}>{eventDate}</BodyText>
                </Pressable>
              </View>
              <BodyText style={styles.mutedSmall}>Touchez une zone pour la modifier · Ratio {templateRatio}</BodyText>
            </Card>

            <Card style={styles.inspector}>
              <View style={styles.rowBetween}>
                <BodyText style={styles.question}>Calque sélectionné</BodyText>
                <Text style={styles.primaryText}>Zone : {activeZone}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                {(['Photo', 'Noms', 'Date', 'Sceau'] as const).map((zone) => (
                  <Pill key={zone} label={zone} active={activeZone === zone} onPress={() => setActiveZone(zone)} />
                ))}
              </ScrollView>
              {activeZone === 'Noms' ? (
                <TextInput
                  accessibilityLabel="Noms affichés sur le faire-part"
                  onChangeText={setNames}
                  style={styles.studioInput}
                  value={names}
                />
              ) : activeZone === 'Date' ? (
                <TextInput
                  accessibilityLabel="Date et lieu affichés sur le faire-part"
                  onChangeText={setEventDate}
                  style={styles.studioInput}
                  value={eventDate}
                />
              ) : (
                <View style={styles.controlRow}>
                  <BodyText style={styles.mutedText}>Typographie</BodyText>
                  <Pill label="Playfair Display" active onPress={() => undefined} />
                </View>
              )}
              <View style={styles.controlRow}>
                <BodyText style={styles.mutedText}>Alignement</BodyText>
                <View style={styles.row}>
                  <Pill label="Gauche" active={false} onPress={() => undefined} />
                  <Pill label="Centre" active onPress={() => undefined} />
                  <Pill label="Droite" active={false} onPress={() => undefined} />
                </View>
              </View>
              <ToggleRow
                title="Filtre photo Skia doré"
                detail="Rendu chaleureux et grain pellicule"
                value={photoFilter}
                onChange={() => setPhotoFilter((value) => !value)}
              />
              <ToggleRow
                title={'Badge "Nouveau / Tendance"'}
                detail="Mise en avant sur le catalogue public"
                value={newBadge}
                onChange={() => setNewBadge((value) => !value)}
              />
            </Card>
            <Card style={styles.schemaRow}>
              <Icon name="code-slash-outline" />
              <BodyText style={styles.question}>Configuration du faire-part</BodyText>
              <Text style={styles.sageBadgeText}>{project?.updatedAt ? 'Enregistrée' : 'Nouveau'}</Text>
            </Card>
            <Card style={styles.catalogCard}>
              <View style={styles.catalogThumb}>
                <Icon name="mail-outline" />
              </View>
              <View style={styles.flexOne}>
                <BodyText style={styles.question}>Aperçu de votre faire-part</BodyText>
                <BodyText style={styles.mutedSmall}>
                  {project?.isPublished ? 'Votre modèle est publié.' : 'Enregistrez vos modifications puis publiez-les.'}
                </BodyText>
              </View>
            </Card>
            <PrimaryButton
              icon="save-outline"
              label={studioSaving ? 'Enregistrement…' : 'Enregistrer mon modèle'}
              disabled={studioSaving || studioLoading}
              onPress={() => void saveStudio(false)}
            />
            <PrimaryButton
              icon="globe-outline"
              label={studioSaving ? 'Publication…' : project?.isPublished ? 'Retirer la publication' : 'Publier mon modèle'}
              disabled={studioSaving || studioLoading}
              onPress={() => void saveStudio(!project?.isPublished)}
            />
          </>
        ) : studioTab === 'assets' ? (
          <View style={styles.stack}>
            <Card>
              <SectionTitle icon="cloud-upload-outline">Ajouter une ressource HTTPS</SectionTitle>
              <TextInput
                onChangeText={setAssetName}
                placeholder="Nom de la ressource"
                style={styles.studioInput}
                value={assetName}
              />
              <TextInput
                autoCapitalize="none"
                keyboardType="url"
                onChangeText={setAssetUrl}
                placeholder="https://..."
                style={styles.studioInput}
                value={assetUrl}
              />
              <View style={styles.row}>
                {(['photo', 'font', 'ornament'] as const).map((value) => (
                  <Pill
                    key={value}
                    label={value === 'photo' ? 'Photo' : value === 'font' ? 'Police' : 'Ornement'}
                    active={assetType === value}
                    onPress={() => setAssetType(value)}
                  />
                ))}
              </View>
              <BodyText style={styles.mutedSmall}>Les fichiers doivent déjà être hébergés ; le studio enregistre leur URL.</BodyText>
              <PrimaryButton
                icon="add-outline"
                label={studioSaving ? 'Ajout…' : 'Ajouter la ressource'}
                disabled={studioSaving || studioLoading}
                onPress={() => void addStudioAsset()}
              />
            </Card>
            {assets.length ? assets.map((asset) => (
              <Card key={asset.id} style={styles.catalogCard}>
                <View style={styles.catalogThumb}>
                  <Icon name={asset.assetType === 'photo' ? 'image-outline' : asset.assetType === 'font' ? 'text-outline' : 'sparkles-outline'} />
                </View>
                <View style={styles.flexOne}>
                  <BodyText style={styles.question}>{asset.name}</BodyText>
                  <BodyText numberOfLines={1} style={styles.mutedSmall}>{asset.assetUrl}</BodyText>
                </View>
                <Pressable
                  accessibilityLabel={`Supprimer ${asset.name}`}
                  accessibilityRole="button"
                  disabled={studioSaving}
                  onPress={() => void deleteStudioAsset(asset.id)}
                >
                  <Icon name="trash-outline" color={colors.primary} />
                </Pressable>
              </Card>
            )) : (
              <Card><BodyText style={styles.mutedText}>Aucune ressource ajoutée à ce mariage.</BodyText></Card>
            )}
          </View>
        ) : (
          <View style={styles.stack}>
            {activeTemplates.map((template) => (
              <Card key={template.slug} style={styles.catalogCard}>
                <View style={styles.catalogThumb}>
                  <Icon name="albums-outline" />
                </View>
                <View style={styles.flexOne}>
                  <Heading style={styles.cardHeading}>{template.name}</Heading>
                  <BodyText style={styles.mutedText}>
                    Version {template.version}{template.slug === templateSlug && project?.isPublished ? ' · Publié' : ''}
                  </BodyText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setTemplateSlug(template.slug);
                    onStudioTab('editor');
                  }}
                >
                  <Icon name="chevron-forward" color={colors.outline} />
                </Pressable>
              </Card>
            ))}
            {!activeTemplates.length ? <BodyText style={styles.mutedText}>Aucun modèle publié n’est disponible.</BodyText> : null}
          </View>
        )}
      </ScrollView>
      <BottomNav
        screen="studio"
        onNavigate={onNavigate}
        onStudioTab={onStudioTab}
        studioTab={studioTab}
      />
    </SafeAreaView>
  );
}

function ToggleRow({
  title,
  detail,
  value,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  onChange: () => void;
}) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={onChange} style={styles.toggleRow}>
      <View style={styles.flexOne}>
        <BodyText style={styles.question}>{title}</BodyText>
        <BodyText style={styles.mutedSmall}>{detail}</BodyText>
      </View>
      <View style={[styles.toggle, value && styles.toggleActive]}>
        <View style={[styles.toggleKnob, value && styles.toggleKnobActive]} />
      </View>
    </Pressable>
  );
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return 'Une erreur inattendue est survenue. Réessayez dans quelques instants.';
  const message = error.message.trim()
  const normalized = message.toLowerCase()
  if (
    normalized.includes('failed to fetch')
    || normalized.includes('network request failed')
    || normalized.includes('networkerror')
    || normalized.includes('load failed')
    || normalized.includes('timeout')
  ) {
    return 'Connexion impossible au serveur. Vérifiez votre connexion Internet et réessayez.'
  }
  if (normalized.includes('invalid login credentials')) {
    return 'Adresse e-mail ou mot de passe invalide.'
  }
  if (normalized.includes('supabase') || normalized.includes('postgrest')) {
    return 'Une erreur technique empêche cette action. Réessayez ou contactez l’assistance.'
  }
  return message || 'Une erreur inattendue est survenue. Réessayez dans quelques instants.'
}

function validWhatsAppUrl(value: string | null): string | null {
  return value && /^https:\/\/wa\.me\/\d{8,15}\?text=/.test(value) ? value : null;
}

function guestWelcomeStorageKey(guestId: string): string {
  return `wednora-guest-welcome-v1:${guestId}`;
}

async function unregisterAndroidPushToken(accessToken: string): Promise<void> {
  if (Platform.OS !== 'android') return;
  const token = await Notifications.getDevicePushTokenAsync();
  if (token.type !== 'android') return;
  await apiRequest('/api/notifications/device-token', {
    method: 'DELETE',
    token: accessToken,
    body: { token: token.data },
  });
}

function AppContent() {
  useAppPreferences();
  const otaCheckInProgress = useRef(false)

  useEffect(() => {
    if (__DEV__) return

    const downloadAvailableUpdate = async () => {
      if (otaCheckInProgress.current) return
      otaCheckInProgress.current = true
      try {
        const update = await Updates.checkForUpdateAsync()
        if (update.isAvailable) {
          await Updates.fetchUpdateAsync()
        }
      } catch (error) {
        console.warn('Impossible de vérifier ou télécharger une mise à jour OTA.', error)
      } finally {
        otaCheckInProgress.current = false
      }
    }

    void downloadAvailableUpdate()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void downloadAvailableUpdate()
    })
    return () => subscription.remove()
  }, [])

  const [route, setRoute] = useState<AppRoute>('auth');
  const [studioTab, setStudioTab] = useState<StudioTab>('editor');
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [organizerSession, setOrganizerSession] = useState<Session | null>(null);
  const [weddingId, setWeddingId] = useState('');
  const [wedding, setWedding] = useState<WeddingSummary | null>(null);
  const [welcomeEmailStatus, setWelcomeEmailStatus] = useState<'sent' | 'failed' | 'unknown' | null>(null);
  const [guestSession, setGuestSession] = useState<{
    accessToken: string;
    portal: InvitationPortal;
  } | null>(null);
  const [guestWelcomeId, setGuestWelcomeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const startupStartedAt = useRef(Date.now()).current;
  const [startupProgress, setStartupProgress] = useState(0.06);
  const [startupMessage, setStartupMessage] = useState('Initialisation de Wednora…');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [guestError, setGuestError] = useState('');
  const [guestAccessExpired, setGuestAccessExpired] = useState(false);
  const [guestLockoutUntil, setGuestLockoutUntil] = useState<number | null>(null);
  const [guestContactUrl, setGuestContactUrl] = useState<string | null>(null);
  const [setupError, setSetupError] = useState('');
  const [legalSlug, setLegalSlug] = useState<LegalDocumentSlug | null>(null);
  const [settingsReturnRoute, setSettingsReturnRoute] = useState<AppRoute>('auth');
  const [supportReturnRoute, setSupportReturnRoute] = useState<AppRoute>('auth');
  const [legalReturnRoute, setLegalReturnRoute] = useState<AppRoute>('auth');
  const lastOpenedPushMessageId = useRef<string | null>(null);
  const pushAccessToken = guestSession?.accessToken
    ?? (organizerSession?.user.user_metadata.accountType === 'couple'
      ? organizerSession.access_token
      : null);
  const [fontsLoaded] = useFonts({
    PlayfairDisplay_500Medium,
    PlayfairDisplay_600SemiBold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
  });

  useEffect(() => {
    if (Platform.OS !== 'android' || !pushAccessToken) return;
    let active = true;
    const registerToken = async (token: string) => {
      if (!active) return;
      await apiRequest('/api/notifications/device-token', {
        method: 'POST',
        token: pushAccessToken,
        body: { token },
      });
    };
    const reportRegistrationError = (error: unknown) => {
      console.warn('Firebase push registration failed.', error instanceof Error ? error.message : 'Unexpected notification error.');
    };
    const tokenListener = Notifications.addPushTokenListener((token) => {
      if (token.type === 'android') {
        void registerToken(token.data).catch(reportRegistrationError);
      }
    });
    const registerCurrentDevice = async () => {
      await Notifications.setNotificationChannelAsync('wedding_messages', {
        name: 'Messages du mariage',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#A24B38',
      });
      let permissions = await Notifications.getPermissionsAsync();
      if (!permissions.granted) permissions = await Notifications.requestPermissionsAsync();
      if (!active || !permissions.granted) return;
      const token = await Notifications.getDevicePushTokenAsync();
      if (token.type === 'android') await registerToken(token.data);
    };
    void registerCurrentDevice().catch(reportRegistrationError);
    return () => {
      active = false;
      tokenListener.remove();
    };
  }, [pushAccessToken]);

  useEffect(() => {
    let active = true;
    const openMessageFromNotification = (response: Notifications.NotificationResponse) => {
      const data = response.notification.request.content.data;
      if (!data || data.type !== 'wedding_message' || typeof data.weddingId !== 'string') return;
      const messageId = typeof data.messageId === 'string' ? data.messageId : '';
      if (messageId && lastOpenedPushMessageId.current === messageId) return;
      if (guestSession) {
        if (guestSession.portal.collaboration.weddingId !== data.weddingId) return;
        if (messageId) lastOpenedPushMessageId.current = messageId;
        setRoute('guest-workspace');
        return;
      }
      if (!organizerSession) return;
      if (messageId) lastOpenedPushMessageId.current = messageId;
      void apiRequest<{ weddings: WeddingSummary[] }>('/api/weddings', {
        token: organizerSession.access_token,
      }).then((result) => {
        if (!active) return;
        const targetWedding = result.weddings.find((item) => item.id === data.weddingId);
        if (!targetWedding) return;
        setWedding(targetWedding);
        setWeddingId(targetWedding.id);
        setRoute('collaboration');
      }).catch((error: unknown) => {
        console.warn('Unable to open the wedding chat from a push notification.', errorMessage(error));
      });
    };
    const responseListener = Notifications.addNotificationResponseReceivedListener(openMessageFromNotification);
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (active && response) openMessageFromNotification(response);
      })
      .catch((error: unknown) => {
        console.warn('Unable to read the last push notification response.', errorMessage(error));
      });
    return () => {
      active = false;
      responseListener.remove();
    };
  }, [guestSession?.accessToken, guestSession?.portal.collaboration.weddingId, organizerSession?.access_token]);

  useEffect(() => {
    let active = true;
    const guestId = guestSession && !organizerSession
      ? guestSession.portal.guest.id
      : null;
    setGuestWelcomeId(null);
    if (!guestId) return () => { active = false; };

    void AsyncStorage.getItem(guestWelcomeStorageKey(guestId))
      .then((seen) => {
        if (active && !seen) setGuestWelcomeId(guestId);
      })
      .catch((error: unknown) => {
        console.error('Impossible de vérifier la présentation de bienvenue invité.', error);
        if (active) setGuestWelcomeId(guestId);
      });

    return () => {
      active = false;
    };
  }, [guestSession?.portal.guest.id, organizerSession?.user.id]);

  const dismissGuestWelcome = useCallback(async () => {
    const guestId = guestWelcomeId;
    setGuestWelcomeId(null);
    if (!guestId) return;
    try {
      await AsyncStorage.setItem(guestWelcomeStorageKey(guestId), 'seen');
    } catch (error) {
      console.error('Impossible d’enregistrer la présentation de bienvenue invité.', error);
    }
  }, [guestWelcomeId]);

  useEffect(() => {
    if (!fontsLoaded) return;
    if (booting) {
      setStartupProgress((current) => Math.max(current, 0.22));
      return;
    }
    setStartupProgress(1);
    setStartupMessage('Votre espace est prêt');
  }, [booting, fontsLoaded]);

  const reportStartupProgress = useCallback<StartupProgress>((progress, message) => {
    setStartupProgress((current) => Math.max(current, progress));
    setStartupMessage(message);
  }, []);

  const expireGuestAccess = useCallback(() => {
    if (guestSession?.accessToken) {
      void unregisterAndroidPushToken(guestSession.accessToken).catch((error: unknown) => {
        console.warn('Unable to remove the expired guest device from push notifications.', errorMessage(error));
      });
    }
    void SecureStore.deleteItemAsync('wednora-guest-session').catch((error) => {
      console.error('Impossible de supprimer la session invité expirée.', error);
    });
    setGuestSession(null);
    setGuestAccessExpired(true);
    setGuestLockoutUntil(null);
    setGuestContactUrl(null);
    setGuestError('Votre accès invité temporaire a pris fin après la date du mariage. Pour continuer, créez un compte mariés.');
    setRoute('auth');
  }, [guestSession?.accessToken]);

  const handleGuestAuthError = useCallback((error: unknown) => {
    if (error instanceof ApiRequestError && error.code === 'guest_access_expired') {
      expireGuestAccess();
      return;
    }
    setGuestError(errorMessage(error));
    if (error instanceof ApiRequestError && error.code === 'invitation_temporarily_locked') {
      setGuestLockoutUntil(Date.now() + (error.retryAfterSeconds ?? 15 * 60) * 1000);
      setGuestContactUrl(validWhatsAppUrl(error.contactUrl));
    }
  }, [expireGuestAccess]);

  const openGuestContact = useCallback(async () => {
    if (!guestContactUrl) return;
    try {
      await Linking.openURL(guestContactUrl);
    } catch {
      setGuestError('Impossible d’ouvrir WhatsApp. Utilisez les coordonnées des mariés indiquées dans votre invitation.');
    }
  }, [guestContactUrl]);

  const openOrganizerDashboard = useCallback(async (
    session: Session,
    initialWedding?: { name: string; eventDate: string },
    reportProgress?: StartupProgress,
  ) => {
    await apiRequest('/api/auth/devices/register', {
      method: 'POST',
      token: session.access_token,
      body: { deviceInfo: currentDeviceInfo() },
    });
    setOrganizerSession(session);
    setAuthError('');
    reportProgress?.(0.62, 'Récupération de votre espace…');
    if (session.user.user_metadata.accountType === 'provider') {
      await apiRequest('/api/providers/me', { token: session.access_token });
      setWedding(null);
      setWeddingId('');
      setRoute('provider');
      return;
    }
    const result = await apiRequest<{ weddings: WeddingSummary[] }>('/api/weddings', {
      token: session.access_token,
    });
    reportProgress?.(0.82, 'Préparation de votre tableau de bord…');
    if (result.weddings.length === 0) {
      setWedding(null);
      setWeddingId('');
      if (initialWedding) {
        reportProgress?.(0.9, 'Création de votre espace mariage…');
        const createdWedding = await apiRequest<{
          id: string;
          name: string;
          eventDate: string | null;
        }>('/api/weddings', {
          method: 'POST',
          token: session.access_token,
          body: {
            name: initialWedding.name,
            eventDate: initialWedding.eventDate || null,
          },
        });
        setWedding({
          id: createdWedding.id,
          name: createdWedding.name,
          event_date: createdWedding.eventDate,
        });
        setWeddingId(createdWedding.id);
        setRoute('home');
        return;
      }
      setRoute('setup');
      return;
    }
    setWedding(result.weddings[0]);
    setWeddingId(result.weddings[0].id);
    setRoute('home');
  }, []);

  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      const reportProgress: StartupProgress = (progress, message) => {
        if (!active) return;
        reportStartupProgress(progress, message);
      };
      try {
        reportProgress(0.1, 'Vérification de la session…');
        const guestToken = await SecureStore.getItemAsync('wednora-guest-session');
        reportProgress(0.3, 'Chargement de votre invitation…');
        if (guestToken) {
          reportProgress(0.52, 'Récupération des détails de l’invitation…');
          try {
            const portal = await apiRequest<InvitationPortal>('/api/invitations/me', {
              token: guestToken,
            });
            if (active) {
              reportProgress(0.9, 'Finalisation de votre invitation…');
              setGuestSession({ accessToken: guestToken, portal });
              setRoute(portal.collaboration.isDelegate ? 'guest-workspace' : 'guest-rsvp');
            }
            return;
          } catch (error) {
            if (active) {
              reportProgress(0.9, 'Ouverture de l’accès invité…');
              handleGuestAuthError(error);
              setRoute('auth');
            }
            return;
          }
        }

        if (!supabase) {
          if (active) {
            reportProgress(0.9, 'Ouverture de la connexion…');
            setRoute('auth');
          }
          return;
        }

        reportProgress(0.48, 'Vérification de votre compte…');
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (data.session) {
          await openOrganizerDashboard(data.session, undefined, reportProgress);
        } else if (active) {
          reportProgress(0.9, 'Ouverture de la connexion…');
          setRoute('auth');
        }
      } catch (error) {
        if (active) {
          reportProgress(0.9, 'Ouverture de votre espace…');
          setAuthError(errorMessage(error));
          setRoute('auth');
        }
      } finally {
        if (active) {
          reportProgress(0.94, 'Finalisation du démarrage…');
          const remainingSplashTime = Math.max(0, 2400 - (Date.now() - startupStartedAt));
          if (remainingSplashTime > 0) {
            await new Promise<void>((resolve) => setTimeout(resolve, remainingSplashTime));
          }
        }
        if (active) {
          setBooting(false);
        }
      }
    };

    void restoreSession();
    return () => {
      active = false;
    };
  }, [handleGuestAuthError, openOrganizerDashboard, reportStartupProgress]);

  useEffect(() => {
    if (!guestSession || guestSession.portal.collaboration.isDelegate) return;
    let active = true;
    let requestInFlight = false;
    const refreshPortal = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const portal = await apiRequest<InvitationPortal>('/api/invitations/me', {
          token: guestSession.accessToken,
        });
        if (!active) return;
        setGuestSession((current) => current ? { ...current, portal } : current);
        if (portal.collaboration.isDelegate) setRoute('guest-workspace');
      } catch (error) {
        if (active) handleGuestAuthError(error);
      } finally {
        requestInFlight = false;
      }
    };
    void refreshPortal();
    const interval = setInterval(() => void refreshPortal(), 5_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [guestSession?.accessToken, guestSession?.portal.collaboration.isDelegate, handleGuestAuthError]);

  useEffect(() => {
    if (!guestSession?.portal.wedding.eventDate) return;
    const eventDate = guestSession.portal.wedding.eventDate;
    const expiresAt = Date.parse(`${eventDate}T00:00:00.000Z`) + 24 * 60 * 60 * 1000;
    if (!Number.isFinite(expiresAt)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const checkExpiration = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        expireGuestAccess();
        return;
      }
      timer = setTimeout(checkExpiration, Math.min(remaining, 24 * 60 * 60 * 1000));
    };
    checkExpiration();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [expireGuestAccess, guestSession?.accessToken, guestSession?.portal.wedding.eventDate]);

  useEffect(() => {
    if (!guestLockoutUntil) return;
    const timeout = setTimeout(() => {
      setGuestLockoutUntil(null);
      setGuestContactUrl(null);
      setGuestError('');
    }, Math.max(0, guestLockoutUntil - Date.now()));
    return () => clearTimeout(timeout);
  }, [guestLockoutUntil]);

  const handleAuth = async ({
    mode,
    email,
    password,
    termsAccepted,
    privacyAccepted,
    weddingName,
    eventDate,
    brideName,
    groomName,
    phone,
    country,
    currency,
    venue,
    address,
    city,
    district,
    streetNumber,
    accountType,
    providerProfile,
  }: {
    mode: AuthMode;
    email: string;
    password: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
    weddingName: string;
    eventDate: string;
    brideName: string;
    groomName: string;
    phone: string;
    country: string;
    currency: string;
    venue: string;
    address: string;
    city: string;
    district: string;
    streetNumber: string;
    accountType: 'couple' | 'provider' | null;
    providerProfile: {
      category: ProviderCategory;
      businessName: string;
      managerName: string;
      phone: string;
      country: string;
      currency: string;
      city: string;
      district: string;
      streetNumber: string;
      serviceArea: string;
      yearsExperience: number;
      description: string;
      categoryDetails: Record<string, string | number | boolean>;
    } | null;
  }) => {
    if (!supabase) {
      setAuthError('Le service de compte est momentanément indisponible. Réessayez plus tard.')
      return;
    }
    if (!email || password.length < 8
      || (mode === 'signup' && (!termsAccepted || !privacyAccepted))
      || (mode === 'signup' && !accountType)
      || (mode === 'signup' && accountType === 'couple'
        && (!weddingName || !brideName || !groomName || !country || !eventDate))) {
      if (mode === 'signup' && !accountType) {
        setAuthError('Choisissez si ce compte est destiné à votre mariage ou à une activité prestataire.');
        return;
      }
      if (mode === 'signup' && (!termsAccepted || !privacyAccepted)) {
        setAuthError('Acceptez les Conditions d’utilisation et la Politique de confidentialité avant de créer votre compte.');
        return;
      }
      if (mode === 'signup' && accountType === 'couple'
        && (!weddingName || !brideName || !groomName || !country || !eventDate)) {
        setAuthError('Complétez le nom du mariage, les noms des mariés, le pays et la date.')
        return
      }
      setAuthError('Saisissez un e-mail valide et un mot de passe d’au moins 8 caractères.');
      return;
    }

    setLoading(true);
    setAuthError('');
    setAuthNotice('');
    setWelcomeEmailStatus(null);
    try {
      if (mode === 'signup') {
        const result = await apiRequest<{
          accessToken: string;
          refreshToken: string;
          welcomeEmailSent?: boolean;
        }>(
          '/api/auth/signup',
          {
            method: 'POST',
            body: {
              email,
              password,
              accountType,
              termsAccepted,
              privacyAccepted,
              providerProfile: accountType === 'provider' ? providerProfile : undefined,
              weddingName,
              brideName,
              groomName,
              phone,
              country,
              currency,
              eventDate,
              venue,
              address,
              city,
              district,
              streetNumber,
            },
          },
        );
        const { data, error } = await supabase.auth.setSession({
          access_token: result.accessToken,
          refresh_token: result.refreshToken,
        });
        if (error) throw error;
        if (!data.session) throw new Error('Impossible d’ouvrir votre session. Réessayez.')
        setWelcomeEmailStatus(result.welcomeEmailSent === false ? 'failed' : 'sent');
        await openOrganizerDashboard(data.session, { name: weddingName, eventDate });
      } else {
        const result = await apiRequest<{
          accessToken: string;
          refreshToken: string;
        }>('/api/auth/login', {
          method: 'POST',
          body: {
            email,
            password,
            deviceInfo: currentDeviceInfo(),
          },
        })
        const { data, error } = await supabase.auth.setSession({
          access_token: result.accessToken,
          refresh_token: result.refreshToken,
        })
        if (error) throw error
        if (!data.session) throw new Error('Impossible d’ouvrir votre session. Réessayez.')
        await openOrganizerDashboard(data.session);
      }
    } catch (error) {
      setAuthError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const createWedding = async (name: string, eventDate: string) => {
    if (!organizerSession) {
      setSetupError('Reconnectez-vous pour créer votre mariage.');
      setRoute('auth');
      return;
    }

    setLoading(true);
    setSetupError('');
    try {
      const result = await apiRequest<{ id: string; name: string; eventDate: string | null }>('/api/weddings', {
        method: 'POST',
        token: organizerSession.access_token,
        body: { name, eventDate: eventDate || null },
      });
      setWeddingId(result.id);
      setWedding({ id: result.id, name: result.name, event_date: result.eventDate });
      setRoute('home');
    } catch (error) {
      setSetupError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  const redeemInvitation = async (email: string, code: string) => {
    setLoading(true);
    setGuestError('');
    setGuestAccessExpired(false);
    try {
      const result = await apiRequest<GuestSessionResponse>('/api/auth/invitations/redeem', {
        method: 'POST',
        body: { email, code },
      });
      await SecureStore.setItemAsync('wednora-guest-session', result.accessToken);
      setGuestSession({
        accessToken: result.accessToken,
        portal: result,
      });
      setGuestLockoutUntil(null);
      setGuestContactUrl(null);
      setRoute(result.collaboration.isDelegate ? 'guest-workspace' : 'guest-rsvp');
    } catch (error) {
      handleGuestAuthError(error);
    } finally {
      setLoading(false);
    }
  };

  const submitGuestRsvp = async (rsvp: RsvpSubmission) => {
    if (!guestSession) return;
    setLoading(true);
    setGuestError('');
    try {
      const portal = await apiRequest<InvitationPortal>('/api/invitations/rsvp', {
        method: 'POST',
        token: guestSession.accessToken,
        body: rsvp,
      });
      setGuestSession({ ...guestSession, portal });
    } catch (error) {
      handleGuestAuthError(error);
    } finally {
      setLoading(false);
    }
  };

  const leaveGuestInvitation = async () => {
    if (guestSession?.accessToken) {
      try {
        await unregisterAndroidPushToken(guestSession.accessToken);
      } catch (error) {
        console.warn('Unable to remove the guest device from push notifications.', errorMessage(error));
      }
    }
    try {
      await SecureStore.deleteItemAsync('wednora-guest-session');
      setGuestSession(null);
      setGuestError('');
      setGuestAccessExpired(false);
      setGuestLockoutUntil(null);
      setGuestContactUrl(null);
      setRoute('auth');
    } catch (error) {
      setGuestError(errorMessage(error));
    }
  };

  const logoutOrganizer = async () => {
    if (
      organizerSession?.access_token
      && organizerSession.user.user_metadata.accountType === 'couple'
    ) {
      try {
        await unregisterAndroidPushToken(organizerSession.access_token);
      } catch (error) {
        console.warn('Unable to remove the organizer device from push notifications.', errorMessage(error));
      }
    }
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) {
        setAuthError(error.message);
        return;
      }
    }
    setOrganizerSession(null);
    setWeddingId('');
    setWedding(null);
    setWelcomeEmailStatus(null);
    setAuthError('');
    setRoute('auth');
  };

  const navigate = (screen: Screen) => {
    if (screen === 'settings') setSettingsReturnRoute(route);
    if (screen === 'support') setSupportReturnRoute(route);
    setRoute(screen);
  };
  const updateGuestPortal = useCallback((portal: InvitationPortal) => {
    setGuestSession((current) => current ? { ...current, portal } : current);
    if (!portal.collaboration.isDelegate) {
      setRoute('guest-rsvp');
      return;
    }
    const hasModule = (module: DelegatedModule) => portal.collaboration.modules.includes(module);
    setRoute((current) => {
      if (current === 'guests' && !hasModule('guest_rsvp')) return 'guest-workspace';
      if (current === 'budget' && !hasModule('budget_suppliers')) return 'guest-workspace';
      if (current === 'studio' && !hasModule('invitations_studio')) return 'guest-workspace';
      if (current === 'invitation-builder'
        && (!hasModule('invitations_studio') || !hasModule('guest_rsvp'))) return 'guest-workspace';
      if (current === 'checkin' && !hasModule('guest_checkin')) return 'guest-workspace';
      return current;
    });
  }, []);
  const guestOnly = Boolean(guestSession && !organizerSession);
  const guestHasModule = (module: DelegatedModule) => guestSession?.portal.collaboration.modules.includes(module) === true;
  const activeWeddingId = guestOnly
    ? guestSession?.portal.collaboration.weddingId ?? ''
    : weddingId;
  const activeAccessToken = guestOnly
    ? guestSession?.accessToken ?? ''
    : organizerSession?.access_token ?? '';
  const activeWedding = wedding ?? (guestSession
    ? {
      id: guestSession.portal.collaboration.weddingId,
      name: guestSession.portal.wedding.name,
      event_date: guestSession.portal.wedding.eventDate,
    }
    : null);
  const backToOrganizerWorkspace = () => setRoute(guestOnly ? 'guest-workspace' : 'home');
  const logoutCurrentSession = () => guestOnly ? leaveGuestInvitation() : logoutOrganizer();
  const openSettings = () => {
    setSettingsReturnRoute(route);
    setRoute('settings');
  };
  const openSupport = () => {
    setSupportReturnRoute(route);
    setRoute('support');
  };
  const openLegal = (slug: LegalDocumentSlug) => {
    setLegalSlug(slug);
    setLegalReturnRoute(route);
    setRoute('legal');
  };
  const handleHardwareBack = useCallback((): boolean => {
    if (route === 'legal') {
      setRoute(legalReturnRoute);
      return true;
    }
    if (route === 'settings') {
      setRoute(settingsReturnRoute);
      return true;
    }
    if (route === 'support') {
      setRoute(supportReturnRoute);
      return true;
    }
    if (route === 'guest-rsvp' && guestSession?.portal.collaboration.isDelegate) {
      setRoute('guest-workspace');
      return true;
    }
    if (
      route === 'collaboration'
      || route === 'chat'
      || route === 'checkin'
      || route === 'services'
      || route === 'invitation-builder'
      || route === 'budget'
      || route === 'guests'
      || route === 'studio'
    ) {
      setRoute(guestOnly ? 'guest-workspace' : 'home');
      return true;
    }
    return false;
  }, [guestOnly, guestSession?.portal.collaboration.isDelegate, legalReturnRoute, route, settingsReturnRoute, supportReturnRoute]);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', handleHardwareBack);
    return () => subscription.remove();
  }, [handleHardwareBack]);
  if (!fontsLoaded || booting) {
    return <SplashScreen progress={startupProgress} message={startupMessage} />;
  }

  return (
    <View style={styles.app}>
      <ThemeStatusBar />
      {route === 'auth' ? (
        <AuthScreen
          mode={authMode}
          onModeChange={(mode) => {
            setAuthMode(mode);
            setAuthError('');
            setAuthNotice('');
          }}
          onGuestCode={redeemInvitation}
          guestError={guestError}
          guestAccessExpired={guestAccessExpired}
          guestLockoutUntil={guestLockoutUntil}
          guestContactAvailable={Boolean(guestContactUrl)}
          onContactCouple={() => void openGuestContact()}
          onOpenSupport={openSupport}
          onLegal={openLegal}
          onSubmit={handleAuth}
          loading={loading}
          error={authError}
          notice={authNotice}
          missingSettings={missingSupabaseSettings}
        />
      ) : route === 'legal' && legalSlug ? (
        <LegalScreen
          slug={legalSlug}
          onBack={() => setRoute(legalReturnRoute)}
          onNavigate={setLegalSlug}
        />
      ) : route === 'settings' ? (
        <SafeAreaContextView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader
            title="Paramètres"
            onBack={() => setRoute(settingsReturnRoute)}
          />
          <SettingsScreen
            providerAccessToken={organizerSession?.user.user_metadata.accountType === 'provider'
              ? organizerSession.access_token
              : undefined}
            onOpenSupport={openSupport}
            onOpenLegal={openLegal}
            onLogout={organizerSession || guestSession ? logoutCurrentSession : undefined}
          />
        </SafeAreaContextView>
      ) : route === 'guest-workspace' && guestSession ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <GuestCollaborationScreen
            weddingId={guestSession.portal.collaboration.weddingId}
            accessToken={guestSession.accessToken}
            modules={guestSession.portal.collaboration.modules}
            canEditSelectedModules={guestSession.portal.collaboration.canEditSelectedModules}
            onPortalUpdate={updateGuestPortal}
            onOpenModule={navigate}
            onOpenChat={() => setRoute('chat')}
            onOpenInvitation={() => {
              setGuestError('');
              setRoute('guest-rsvp');
            }}
            onOpenSettings={openSettings}
            onLogout={leaveGuestInvitation}
          />
        </SafeAreaView>
      ) : route === 'guest-rsvp' && guestSession ? (
        <InvitationScreen
          key={guestSession.portal.guest.id}
          portal={guestSession.portal}
          accessToken={guestSession.accessToken}
          onSubmit={submitGuestRsvp}
          onLogout={leaveGuestInvitation}
          onOpenSettings={openSettings}
          saving={loading}
          error={guestError}
          onBackToWorkspace={
            guestSession.portal.collaboration.isDelegate
              ? () => setRoute('guest-workspace')
              : undefined
          }
        />
      ) : route === 'checkin' && activeWeddingId && activeAccessToken
        && (organizerSession || guestHasModule('guest_checkin')) ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader
            title="Accueil & placement"
            onBack={backToOrganizerWorkspace}
            onLogout={logoutCurrentSession}
          />
          <GuestCheckInScreen
            weddingId={activeWeddingId}
            accessToken={activeAccessToken}
            canEdit={Boolean(organizerSession || guestSession?.portal.collaboration.canEditSelectedModules)}
          />
        </SafeAreaView>
      ) : route === 'setup' ? (
        <WeddingSetupScreen
          onSubmit={createWedding}
          onLogout={logoutOrganizer}
          loading={loading}
          error={setupError}
        />
      ) : route === 'provider' && organizerSession ? (
        <ProviderDashboardScreen
          accessToken={organizerSession.access_token}
          onLogout={logoutOrganizer}
          onOpenSettings={openSettings}
        />
      ) : route === 'home' && wedding && organizerSession ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <DashboardScreen
            wedding={wedding}
            accessToken={organizerSession.access_token}
            welcomeEmailStatus={welcomeEmailStatus}
            onNavigate={navigate}
            onStudioTab={setStudioTab}
          />
          <BottomNav
            screen="home"
            onNavigate={navigate}
            onStudioTab={setStudioTab}
            studioTab={studioTab}
          />
        </SafeAreaView>
      ) : route === 'collaboration' && wedding && organizerSession ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader title="Co-organisation" onBack={() => setRoute('home')} onLogout={logoutOrganizer} />
          <CoupleCollaborationScreen
            weddingId={wedding.id}
            accessToken={organizerSession.access_token}
          />
        </SafeAreaView>
      ) : route === 'chat' && activeWeddingId && activeAccessToken ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader
            title="Messagerie"
            onBack={() => setRoute(guestOnly ? 'guest-workspace' : 'collaboration')}
            onLogout={logoutCurrentSession}
          />
          <ScrollView contentContainerStyle={styles.adminContent}>
            <ChatPanel
              weddingId={activeWeddingId}
              accessToken={activeAccessToken}
              senderType={guestOnly ? 'guest' : 'couple'}
            />
          </ScrollView>
        </SafeAreaView>
      ) : route === 'services' && activeWedding && organizerSession ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader title="Services prestataires" onBack={backToOrganizerWorkspace} onLogout={logoutOrganizer} />
          <ProviderMarketplaceScreen
            wedding={activeWedding}
            accessToken={organizerSession.access_token}
            initialPhone={typeof organizerSession.user.user_metadata.phone === 'string'
              ? organizerSession.user.user_metadata.phone
              : ''}
            onOpenBudget={() => setRoute('budget')}
          />
          <BottomNav
            screen="services"
            onNavigate={navigate}
            onStudioTab={setStudioTab}
            studioTab={studioTab}
          />
        </SafeAreaView>
      ) : route === 'invitation-builder' && activeWedding && activeAccessToken
        && (organizerSession || (guestHasModule('invitations_studio') && guestHasModule('guest_rsvp'))) ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <InvitationBuilderScreen
            wedding={activeWedding}
            accessToken={activeAccessToken}
            onBack={backToOrganizerWorkspace}
            onManageInvitations={() => setRoute('guests')}
          />
        </SafeAreaView>
      ) : route === 'budget' && activeAccessToken
        && (organizerSession || guestHasModule('budget_suppliers')) ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader title="Budget & prestataires" onBack={backToOrganizerWorkspace} onLogout={logoutCurrentSession} />
          <BudgetManagerScreen weddingId={activeWeddingId} accessToken={activeAccessToken} />
          {!guestOnly ? (
            <BottomNav
              screen="budget"
              onNavigate={navigate}
              onStudioTab={setStudioTab}
              studioTab={studioTab}
            />
          ) : null}
        </SafeAreaView>
      ) : route === 'guests' && activeWeddingId && activeAccessToken
        && (organizerSession || guestHasModule('guest_rsvp')) ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader
            title="Invités & boissons"
            onBack={backToOrganizerWorkspace}
            onLogout={logoutCurrentSession}
          />
          <GuestManagerScreen
            weddingId={activeWeddingId}
            accessToken={activeAccessToken}
          />
          {!guestOnly ? (
            <BottomNav
              screen="guests"
              onNavigate={navigate}
              onStudioTab={setStudioTab}
              studioTab={studioTab}
            />
          ) : null}
        </SafeAreaView>
      ) : route === 'studio' && activeWeddingId && activeAccessToken
        && (organizerSession || guestHasModule('invitations_studio')) ? (
        <StudioScreen
          onNavigate={(screen) => setRoute(guestOnly ? 'guest-workspace' : screen)}
          studioTab={studioTab}
          onStudioTab={setStudioTab}
          onLogout={logoutCurrentSession}
          weddingId={activeWeddingId}
          accessToken={activeAccessToken}
        />
      ) : route === 'support' ? (
        <SafeAreaView style={styles.safeArea}>
          <ThemeStatusBar />
          <AdminHeader
            title="Centre d’aide"
            onBack={() => setRoute(supportReturnRoute)}
            onLogout={organizerSession || guestSession ? logoutCurrentSession : undefined}
          />
          <SupportScreen
            accessToken={organizerSession?.access_token}
            isGuest={guestOnly}
            onBack={() => setRoute(supportReturnRoute)}
            backLabel={supportReturnRoute === 'settings'
              ? 'Retour aux paramètres'
              : organizerSession ? 'Retour au tableau de bord' : 'Retour à la connexion'}
          />
        </SafeAreaView>
      ) : route === 'studio' && organizerSession ? (
        <StudioScreen
          onNavigate={navigate}
          studioTab={studioTab}
          onStudioTab={setStudioTab}
          onLogout={logoutOrganizer}
          weddingId={weddingId}
          accessToken={organizerSession.access_token}
        />
      ) : null}
      {guestOnly && guestSession && guestWelcomeId === guestSession.portal.guest.id ? (
        <GuestWelcomeOverlay
          portal={guestSession.portal}
          onContinue={() => void dismissGuestWelcome()}
        />
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppPreferencesProvider>
        <AppContent />
      </AppPreferencesProvider>
    </SafeAreaProvider>
  );
}

const guestWelcomeStyles = createThemedStyles(() => StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    backgroundColor: 'rgba(20, 29, 42, 0.72)',
  },
  card: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
    borderRadius: 28,
    paddingHorizontal: 26,
    paddingTop: 32,
    paddingBottom: 26,
    backgroundColor: colors.white,
    elevation: 12,
    shadowColor: '#172B3F',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
  },
  flower: {
    width: 70,
    height: 70,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 35,
    marginBottom: 22,
    backgroundColor: colors.roseLight,
  },
  eyebrow: {
    color: colors.primary,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 9,
    letterSpacing: 1.8,
    textAlign: 'center',
  },
  title: {
    marginTop: 12,
    color: colors.ink,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 28,
    lineHeight: 36,
    textAlign: 'center',
  },
  weddingName: {
    marginTop: 7,
    color: colors.primary,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    textAlign: 'center',
  },
  message: {
    marginTop: 20,
    color: colors.muted,
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
  },
  button: {
    width: '100%',
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    borderRadius: 16,
    marginTop: 26,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
  },
  buttonText: {
    color: colors.white,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 13,
  },
}));

const styles = createThemedStyles(() => StyleSheet.create({
  guestTopbar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  guestActions: { flexDirection: 'row', gap: 5 },
  guestMenuButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  guestBrand: { flex: 1 },
  guestBrandName: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 17 },
  guestBrandCaption: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8, letterSpacing: 1.2 },
  guestDrawerLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20, flexDirection: 'row' },
  guestDrawerScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.42)' },
  guestDrawer: { width: '82%', maxWidth: 320, height: '100%', backgroundColor: '#172B3F', paddingTop: 28, paddingHorizontal: 16, gap: 8, elevation: 10 },
  guestDrawerHeader: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  guestDrawerBrand: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  guestDrawerCaption: { color: '#DCE5EB', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8, letterSpacing: 1.2 },
  guestDrawerAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  guestDrawerActionText: { flex: 1, color: colors.white, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  guestDrawerDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 8 },
  app: { flex: 1, backgroundColor: colors.background },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? NativeStatusBar.currentHeight ?? 0 : 0,
  },
  body: {
    color: colors.ink,
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 14,
    lineHeight: 21,
  },
  heading: {
    color: colors.ink,
    fontFamily: 'PlayfairDisplay_500Medium',
    fontSize: 21,
    lineHeight: 28,
  },
  invitationContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 32, gap: 16 },
  ticketPageButton: { minHeight: 42, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: 15, marginTop: 5 },
  ticketPageButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  invitationTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 24 },
  organizerLink: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4 },
  organizerText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  invitationHeader: { alignItems: 'center', gap: 5 },
  seal: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.roseLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 5,
  },
  sealText: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24 },
  sealFlower: {
    position: 'absolute',
    right: -2,
    bottom: -1,
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: colors.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    color: colors.primary,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 10,
    letterSpacing: 1.4,
  },
  coupleTitle: { fontSize: 27, lineHeight: 33 },
  eventMeta: { color: colors.muted, fontSize: 11, fontStyle: 'italic', textAlign: 'center' },
  card: {
    backgroundColor: colors.white,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    padding: 17,
    gap: 12,
  },
  greetingCard: { width: '100%', marginTop: 8, padding: 16 },
  greetingTitle: { fontSize: 18, lineHeight: 24 },
  mutedText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  mutedSmall: { color: colors.muted, fontSize: 11, lineHeight: 17 },
  invitationCard: { padding: 0, overflow: 'hidden', gap: 0 },
  invitationPhoto: { height: 172, justifyContent: 'flex-end', padding: 14 },
  invitationPhotoImage: { position: 'absolute', width: '100%', height: '100%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  photoShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(29,27,25,0.12)',
  },
  photoLabel: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.9)',
    color: colors.ink,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  invitationAction: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 18 },
  waxButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    borderWidth: 3,
    borderColor: colors.surface,
  },
  actionEyebrow: {
    color: colors.primary,
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 9,
    letterSpacing: 0.8,
    marginTop: 7,
  },
  invitationDetails: { alignItems: 'center', gap: 6, paddingTop: 12 },
  quote: { fontSize: 17, fontStyle: 'italic', textAlign: 'center' },
  deadlineText: { color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10, textAlign: 'center' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  sectionHeading: { fontSize: 22 },
  question: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14, lineHeight: 20, color: colors.ink },
  choiceButton: {
    minHeight: 46,
    borderRadius: 26,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceHighest,
  },
  choiceButtonActive: { backgroundColor: colors.primary },
  choiceText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, flex: 1, paddingRight: 8 },
  choiceTextActive: { color: colors.white },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  rowBetween: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flexOne: { flex: 1 },
  segmented: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    backgroundColor: colors.surfaceHigh,
    borderRadius: 22,
    padding: 5,
    gap: 5,
  },
  pill: {
    minHeight: 38,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  pillActive: { backgroundColor: colors.white, shadowColor: colors.ink, shadowOpacity: 0.07, shadowRadius: 5, elevation: 1 },
  pillText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  pillTextActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  menuList: { gap: 7, marginTop: 3 },
  beverageRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft, paddingVertical: 6 },
  quantityControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quantityButton: { width: 28, height: 28, borderRadius: 15, backgroundColor: colors.roseLight, alignItems: 'center', justifyContent: 'center' },
  quantityDisabled: { opacity: 0.4 },
  quantityButtonText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, lineHeight: 20 },
  quantityValue: { minWidth: 18, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, textAlign: 'center' },
  menuOption: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 11, borderRadius: 14, backgroundColor: colors.surfaceHigh },
  menuOptionSelected: { backgroundColor: '#F1E5DF' },
  radio: { width: 17, height: 17, borderRadius: 9, borderWidth: 2, borderColor: colors.outlineSoft, alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: colors.primary },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  menuTitle: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, lineHeight: 15 },
  inputLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, marginTop: 4 },
  notesInput: { minHeight: 62, textAlignVertical: 'top', backgroundColor: colors.white, borderRadius: 14, padding: 12, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11 },
  inlineHeading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  inputWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: colors.white, borderRadius: 24, paddingHorizontal: 12, marginTop: 3 },
  songInput: { flex: 1, height: 42, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, color: colors.ink },
  mapPreview: { height: 112, backgroundColor: '#D9E8D8', borderRadius: 15, marginVertical: 4, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  mapRoad: { width: '120%', height: 34, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#B5CEB5', transform: [{ rotate: '-12deg' }] },
  mapPin: { position: 'absolute', top: 31, left: '54%' },
  mapCaption: { position: 'absolute', bottom: 8, right: 10, color: colors.sage, fontSize: 8, letterSpacing: 1 },
  cardHeading: { fontSize: 17, lineHeight: 24 },
  infoCard: { backgroundColor: '#F4EFEB' },
  dressCode: { backgroundColor: colors.sageLight },
  primaryButton: {
    minHeight: 50,
    borderRadius: 28,
    backgroundColor: colors.primary,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: colors.primary,
    shadowOpacity: 0.14,
    shadowRadius: 7,
    elevation: 2,
  },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, textAlign: 'center' },
  pressed: { opacity: 0.84, transform: [{ scale: 0.99 }] },
  submitButton: { marginTop: 3 },
  syncNote: { fontSize: 9, textAlign: 'center', color: colors.muted, marginTop: -8 },
  ticketCard: { alignItems: 'center', borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white },
  ticketNote: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 16, textAlign: 'center' },
  ticketQr: { width: 200, height: 200, marginVertical: 5 },
  ticketCodeLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  ticketCode: { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold', fontSize: 17, letterSpacing: 2 },
  ticketName: { fontSize: 18 },
  ticketMeta: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  rsvpError: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 12, padding: 10, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  adminHeader: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    gap: 8,
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineSoft,
  },
  headerIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  headerTitles: { flex: 1 },
  adminTitle: { fontSize: 19, lineHeight: 25 },
  adminContent: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: 16, paddingBottom: 30, gap: 16 },
  budgetSummary: { padding: 20 },
  budgetTotal: { fontSize: 28, lineHeight: 36, marginTop: 3 },
  sageBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.sageLight, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  statusDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.sage },
  sageBadgeText: { color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  progressTrack: { height: 10, borderRadius: 6, backgroundColor: colors.surfaceHighest, flexDirection: 'row', overflow: 'hidden', marginTop: 8 },
  progressPaid: { backgroundColor: colors.sage },
  progressDue: { backgroundColor: colors.rose },
  budgetLegend: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  legendColumn: { gap: 2, minWidth: 75 },
  legendLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendAmount: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  engagedRow: { marginTop: 12, backgroundColor: colors.surfaceHigh, borderRadius: 14, padding: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  primaryText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  deadlineCard: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: colors.surfaceHigh },
  deadlineIcon: { width: 38, height: 38, borderRadius: 20, backgroundColor: '#E8D9D2', alignItems: 'center', justifyContent: 'center' },
  deadlineBadge: { color: colors.primary, backgroundColor: '#E8D9D2', borderRadius: 15, paddingHorizontal: 8, paddingVertical: 3, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  stack: { gap: 12 },
  vendorInfo: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  vendorImage: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surfaceHigh },
  vendorImagePlaceholder: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  vendorName: { fontSize: 17, lineHeight: 22 },
  vendorAmount: { fontSize: 17, lineHeight: 22 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.sageLight, borderRadius: 15, paddingHorizontal: 8, paddingVertical: 5 },
  statusText: { color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  vendorProgress: { height: 5, borderRadius: 5, backgroundColor: colors.surfaceHighest, overflow: 'hidden' },
  vendorProgressValue: { height: '100%', borderRadius: 5, backgroundColor: colors.sage },
  addButton: { backgroundColor: colors.rose },
  exportRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: colors.surfaceHigh, borderRadius: 26 },
  paymentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  paymentTimeline: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  paymentDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.rose },
  bottomNav: { minHeight: Platform.OS === 'android' ? 112 : 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: colors.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, paddingHorizontal: 2, paddingTop: 8, paddingBottom: Platform.OS === 'android' ? 38 : 8 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6 },
  navLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9, lineHeight: 12 },
  navLabelActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  filterRow: { gap: 6, paddingVertical: 3 },
  sageText: { color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  studioBadge: { color: colors.muted, backgroundColor: colors.surfaceHigh, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 7, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  canvasOuter: { padding: 16 },
  versionBadge: { color: colors.primary, backgroundColor: colors.roseLight, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  canvas: { backgroundColor: colors.white, borderRadius: 20, alignItems: 'center', padding: 16, marginTop: 4, shadowColor: colors.ink, shadowOpacity: 0.08, shadowRadius: 10, elevation: 2 },
  canvasAccent: { width: 50, height: 2, borderRadius: 2, backgroundColor: colors.rose, marginBottom: 13 },
  canvasPhotoWrap: { width: '100%', aspectRatio: 1, borderRadius: 17, overflow: 'hidden', borderWidth: 2, borderColor: colors.primary },
  canvasPhoto: { width: '100%', height: '100%' },
  zoneTag: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(29,27,25,0.7)', color: colors.white, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8 },
  canvasSeal: { width: 44, height: 44, borderRadius: 23, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: -18, borderWidth: 2, borderColor: colors.white },
  canvasNames: { alignItems: 'center', paddingVertical: 9 },
  zoneEyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9, letterSpacing: 1 },
  previewNames: { fontSize: 27, lineHeight: 34, textAlign: 'center' },
  floralDivider: { color: colors.outlineSoft, fontSize: 16, marginVertical: 1 },
  canvasDate: { alignItems: 'center', paddingVertical: 7 },
  dateText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12, letterSpacing: 0.4, textAlign: 'center', marginTop: 4 },
  inspector: { backgroundColor: colors.surface, padding: 16 },
  controlRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  studioInput: { minHeight: 50, backgroundColor: colors.white, borderRadius: 15, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 14, paddingVertical: 11, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, color: colors.ink },
  toggleRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 18, padding: 12, gap: 12 },
  toggle: { width: 42, height: 24, borderRadius: 14, backgroundColor: colors.surfaceHighest, padding: 3, justifyContent: 'center' },
  toggleActive: { backgroundColor: colors.sage },
  toggleKnob: { width: 18, height: 18, borderRadius: 10, backgroundColor: colors.white },
  toggleKnobActive: { alignSelf: 'flex-end' },
  schemaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.surfaceHigh },
  catalogCard: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catalogThumb: { width: 42, height: 42, borderRadius: 22, backgroundColor: colors.roseLight, alignItems: 'center', justifyContent: 'center' },
  assetPhoto: { width: '100%', height: 170, borderRadius: 18 },
}));
