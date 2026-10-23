import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { ask, importModelFromPhone, modelInstalled, modelSizeMb, removeModel, StageError, type Answer } from '@/features/assistant/engine';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { messageFor } from '@/lib/errors';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, space } from '@/theme/tokens';
import { Button, LogoMark, Notice, Screen, StateView, Text } from '@/ui';
import { ArrowRight, ChatCircle, LockSimple } from '@/ui/icons';

type Turn = { id: number; question: string; answer?: Answer; error?: string; detail?: string };

// What each lookup is called on screen.
const LOOKUP_LABEL: Record<string, string> = {
  get_summary: 'your figures',
  get_daily_figures: 'daily figures',
  get_top_products: 'best sellers',
  get_restock_advice: 'stock levels',
  get_debts: 'debts',
  get_expenses_by_category: 'expenses',
  find_product: 'products',
};

const SUGGESTIONS = ['How did I do this week?', 'What should I restock?', 'Who owes me money?'];

export default function Assistant() {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const [installed, setInstalled] = useState(modelInstalled);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);

  if (!can(business, 'ai.use')) {
    return (
      <Screen>
        <Text variant="title" accessibilityRole="header">
          Ask Clario
        </Text>
        <StateView icon={LockSimple} title="Not available for your role" body="Ask the business owner if you need Clario’s answers." />
      </Screen>
    );
  }

  async function addModel() {
    setImporting(true);
    setImportError(null);
    try {
      if ((await importModelFromPhone()) === 'imported') setInstalled(true);
    } catch (e) {
      setImportError(messageFor(e, 'The file couldn’t be added. Check there’s at least 2 GB free and try again.'));
    } finally {
      setImporting(false);
    }
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const id = nextId.current++;
    setTurns((t) => [...t, { id, question }]);
    setDraft('');
    setBusy(true);
    try {
      const answer = await ask(question, business);
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, answer } : x)));
    } catch (e) {
      // Test version: say which step failed and show the engine's own message, so testers can report it.
      const error = e instanceof StageError ? `Clario couldn’t answer that: something went wrong while ${e.stage}.` : messageFor(e, 'Clario couldn’t answer that. Try again.');
      const detail = e instanceof StageError ? e.detail : undefined;
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, error, detail } : x)));
    } finally {
      setBusy(false);
    }
  }

  if (!installed) {
    return (
      <Screen>
        <Text variant="title" accessibilityRole="header">
          Ask Clario
        </Text>
        <StateView
          icon={ChatCircle}
          title="Add Clario’s AI to this phone"
          body="Test version: pick the Clario AI file (ending in .gguf) you copied onto this phone. It runs on the phone itself, so your questions don’t go to anyone else."
          action={importing ? undefined : { label: 'Choose the AI file', onPress: addModel }}
        />
        {importing && <Notice title="Adding the AI file…">This can take a minute for a large file. Keep the app open.</Notice>}
        {importError && <Notice tone="error" title={importError} />}
      </Screen>
    );
  }

  const canSend = !busy && draft.trim().length > 0;
  const footer = (
    <View style={[styles.composer, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="Ask about sales, profit, stock, debts…"
        placeholderTextColor={colors.inkMuted}
        style={[styles.input, { color: colors.ink }]}
        accessibilityLabel="Your question"
        returnKeyType="send"
        onSubmitEditing={() => send(draft)}
        editable={!busy}
        maxLength={300}
      />
      <Pressable
        onPress={() => send(draft)}
        disabled={!canSend}
        accessibilityRole="button"
        accessibilityLabel="Ask"
        style={[styles.send, { backgroundColor: canSend ? colors.brand : colors.sunken }]}
      >
        <ArrowRight size={22} color={canSend ? colors.onBrand : colors.inkFaint} weight="bold" />
      </Pressable>
    </View>
  );

  return (
    <Screen footer={footer}>
      <Text variant="title" accessibilityRole="header">
        Ask Clario
      </Text>
      <Text variant="body" tone="muted">
        Answers come from your own records, looked up as you, right now.
      </Text>

      {turns.length === 0 && (
        <View style={styles.suggestions}>
          {SUGGESTIONS.map((s) => (
            <Button key={s} label={s} variant="secondary" onPress={() => send(s)} disabled={busy} />
          ))}
        </View>
      )}

      {turns.map((turn) => (
        <View key={turn.id} style={styles.turn}>
          <View style={[styles.question, { backgroundColor: colors.brandSoft }]}>
            <Text variant="body">{turn.question}</Text>
          </View>
          <View style={[styles.answer, { backgroundColor: colors.surface, borderColor: colors.rule }]}>
            <View style={styles.answerHead}>
              <LogoMark size={18} variant="brand" />
              <Text variant="labelStrong">Clario</Text>
            </View>
            {turn.answer ? (
              <>
                <Text variant="body" selectable>
                  {turn.answer.text}
                </Text>
                <Text variant="caption" tone="faint">
                  {turn.answer.lookups.length
                    ? `Checked ${[...new Set(turn.answer.lookups.map((l) => LOOKUP_LABEL[l.name] ?? 'records'))].join(', ')}`
                    : 'No records checked'}
                  {` · ${turn.answer.seconds.toFixed(1)} s`}
                </Text>
              </>
            ) : turn.error ? (
              <>
                <Text variant="body" tone="loss">
                  {turn.error}
                </Text>
                {turn.detail && (
                  <Text variant="caption" tone="muted" selectable>
                    Details for Clario’s team (test version): {turn.detail}
                  </Text>
                )}
              </>
            ) : (
              <Text variant="body" tone="muted" accessibilityLiveRegion="polite">
                {turn.id === 1 ? 'Getting Clario ready, then checking your records…' : 'Checking your records…'}
              </Text>
            )}
          </View>
        </View>
      ))}

      <View style={styles.manage}>
        <Text variant="caption" tone="faint">
          Test version · AI file on this phone: {modelSizeMb()} MB
        </Text>
        <Button
          label="Remove AI file"
          variant="quiet"
          disabled={busy}
          onPress={async () => {
            await removeModel();
            setTurns([]);
            setInstalled(false);
          }}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  suggestions: { gap: space[2], marginTop: space[2] },
  turn: { gap: space[2] },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    borderRadius: radius.card,
    borderBottomRightRadius: radius.sm,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
  },
  answer: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.card, borderTopLeftRadius: radius.sm, padding: space[4], gap: space[2] },
  answerHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingLeft: space[4],
    paddingRight: space[1],
    paddingVertical: space[1],
  },
  input: { flex: 1, fontSize: 16, minHeight: 44, fontFamily: fonts.regular },
  send: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  manage: { marginTop: space[6], gap: space[1], alignItems: 'flex-start' },
});
