import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet } from 'react-native';
import { useToast } from '@/components/Toast';
import { Button, Field, Screen } from '@/components/ui';
import { goBack } from '@/lib/nav';
import { confirm, geocodeAddress, openMaps, staticMapUrl } from '@/lib/platform';
import { useStore } from '@/lib/store';
import { formatPhone, onlyDigits, plural } from '@/lib/utils';
import { radius } from '@/theme';

const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

export default function ClientForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, addClient, updateClient, deleteClient } = useStore();
  const toast = useToast();
  const editing = data.clients.find((c) => c.id === id);

  const [name, setName] = useState(editing?.name ?? '');
  const [phone, setPhone] = useState(editing?.phone ?? '');
  const [whatsapp, setWhatsapp] = useState(editing?.whatsapp ?? '');
  const [email, setEmail] = useState(editing?.email ?? '');
  const [address, setAddress] = useState(editing?.address ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [coords, setCoords] = useState(editing?.lat && editing?.lng ? { lat: editing.lat, lng: editing.lng } : undefined);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const reqId = useRef(0);

  useEffect(() => {
    const my = ++reqId.current;
    const timer = setTimeout(
      async () => {
        const result = address.trim() ? await geocodeAddress(address) : undefined;
        if (my === reqId.current) setCoords(result);
      },
      address.trim() ? 700 : 0,
    );
    return () => clearTimeout(timer);
  }, [address]);

  const duplicate = !editing && data.clients.find((c) => onlyDigits(c.phone) === onlyDigits(phone) && onlyDigits(phone).length >= 10);

  const save = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Informe o nome do cliente.';
    if (onlyDigits(phone).length < 10) e.phone = 'Informe o telefone com DDD.';
    if (whatsapp.trim() && onlyDigits(whatsapp).length < 10) e.whatsapp = 'Informe o WhatsApp com DDD (ou deixe vazio).';
    if (email.trim() && !isEmail(email.trim())) e.email = 'E-mail inválido.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const payload = {
      name: name.trim(),
      phone,
      whatsapp: whatsapp.trim() || undefined,
      email: email.trim() || undefined,
      address: address.trim() || undefined,
      lat: address.trim() ? coords?.lat : undefined,
      lng: address.trim() ? coords?.lng : undefined,
      notes: notes.trim() || undefined,
    };
    if (editing) {
      updateClient(editing.id, payload);
      toast('Cliente atualizado');
    } else {
      addClient(payload);
      toast('Cliente cadastrado');
    }
    goBack('/clientes');
  };

  const remove = () => {
    if (!editing) return;
    const jobs = data.jobs.filter((j) => j.clientId === editing.id).length;
    const quotes = data.quotes.filter((q) => q.clientId === editing.id).length;
    confirm(
      'Excluir cliente',
      `Excluir ${editing.name}? ${jobs || quotes ? `Também serão apagados ${plural(jobs, 'serviço', 'serviços')}, ${plural(quotes, 'orçamento', 'orçamentos')} e os pagamentos registrados. ` : ''}Esta ação não pode ser desfeita.`,
      () => {
        deleteClient(editing.id);
        toast('Cliente excluído', 'info');
        if (router.canDismiss()) router.dismissAll();
        router.replace('/clientes');
      },
      'Excluir',
    );
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: editing ? 'Editar cliente' : 'Novo cliente' }} />
      <Field label="Nome" value={name} onChangeText={setName} placeholder="Nome do cliente ou empresa" autoFocus={!editing} error={errors.name} />
      <Field
        label="Telefone"
        value={phone}
        onChangeText={(t) => setPhone(formatPhone(t))}
        placeholder="(11) 90000-0000"
        keyboardType="phone-pad"
        error={errors.phone}
        hint={duplicate ? `Atenção: ${duplicate.name} já usa este telefone.` : undefined}
      />
      <Field
        label="WhatsApp (se for diferente)"
        value={whatsapp}
        onChangeText={(t) => setWhatsapp(formatPhone(t))}
        placeholder="Deixe vazio para usar o telefone"
        keyboardType="phone-pad"
        error={errors.whatsapp}
      />
      <Field label="E-mail (opcional)" value={email} onChangeText={setEmail} placeholder="cliente@email.com" keyboardType="email-address" autoCapitalize="none" error={errors.email} />
      <Field label="Endereço" value={address} onChangeText={setAddress} placeholder="Rua, número, bairro" />
      {coords ? (
        <Pressable onPress={() => openMaps(address, coords)} accessibilityRole="imagebutton" accessibilityLabel="Ver no mapa">
          <Image source={{ uri: staticMapUrl(coords) }} style={styles.map} />
        </Pressable>
      ) : null}
      <Field label="Observações" value={notes} onChangeText={setNotes} placeholder="Preferências, referências, acesso ao local..." multiline />
      <Button title={editing ? 'Salvar alterações' : 'Cadastrar cliente'} icon="checkmark-circle" onPress={save} />
      {editing ? <Button title="Excluir cliente" icon="trash-outline" variant="danger" onPress={remove} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', height: 150, borderRadius: radius.md },
});
