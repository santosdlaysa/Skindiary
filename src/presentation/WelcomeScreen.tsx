import React, { useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Body, Button, Screen } from "./components/UI";
import { theme } from "./theme";

const slides = [
  {
    label: "Rotina",
    title: "Sua rotina de skincare, no seu ritmo",
    description:
      "Planeje os cuidados da manhã e da noite e marque cada etapa conforme usar seus produtos.",
    image: require("../../assets/routine-cleanser.png"),
  },
  {
    label: "Produtos",
    title: "Seus produtos em um só lugar",
    description:
      "Cadastre os produtos que você usa, organize os dias de uso e consulte suas anotações e validades.",
    image: require("../../assets/routine-sunscreen.png"),
  },
  {
    label: "Diário da pele",
    title: "Acompanhe como sua pele se sente",
    description:
      "Registre suas observações no diário e consulte o histórico dos seus cuidados.",
    image: require("../../assets/routine-serum.png"),
  },
];

export function WelcomeScreen({
  onChoose,
}: {
  onChoose: (mode: "login" | "signup") => void;
}) {
  const [index, setIndex] = useState(0);
  const current = slides[index];
  const isLast = index === slides.length - 1;

  return (
    <Screen>
      <ScrollView contentContainerStyle={st.content}>
        <View style={st.brand}>
          <Image
            source={require("../../adaptive-icon.png")}
            style={st.brandIcon}
          />
          <Text style={st.brandName}>Skindiary</Text>
        </View>

        <View style={st.hero}>
          <View style={st.halo} />
          <Image
            source={current.image}
            style={st.heroImage}
            resizeMode="contain"
            accessible={false}
          />
        </View>

        <View style={st.copy}>
          <Text
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
            style={st.title}
          >
            {current.title}
          </Text>
          <Body style={st.description}>{current.description}</Body>
        </View>

        <View accessibilityRole="tablist" style={st.pages}>
          {slides.map(({ label }, position) => (
            <Pressable
              key={label}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: index === position }}
              onPress={() => setIndex(position)}
              style={st.pageButton}
            >
              <View style={[st.dot, index === position && st.activeDot]} />
            </Pressable>
          ))}
        </View>

        <View style={st.actions}>
          <Button
            title={isLast ? "Criar minha conta" : "Continuar"}
            onPress={() => {
              if (isLast) onChoose("signup");
              else setIndex(index + 1);
            }}
          />
          <Button
            title="Já tenho conta"
            variant="text"
            onPress={() => onChoose("login")}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 460,
    alignSelf: "center",
    justifyContent: "center",
    paddingTop: 18,
    paddingBottom: 12,
  },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginBottom: 22,
  },
  brandIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.soft,
  },
  brandName: {
    fontSize: 20,
    fontWeight: "800",
    color: theme.colors.primaryDark,
  },
  hero: {
    minHeight: 218,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: theme.colors.soft,
    borderRadius: 28,
    marginBottom: 23,
  },
  halo: {
    position: "absolute",
    width: 182,
    height: 182,
    borderRadius: 91,
    backgroundColor: theme.colors.surface,
    opacity: 0.75,
  },
  heroImage: { width: 160, height: 192 },
  copy: { gap: 10 },
  title: {
    color: theme.colors.ink,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.7,
  },
  description: { color: theme.colors.muted },
  pages: { flexDirection: "row", marginVertical: 5 },
  pageButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.colors.border,
  },
  activeDot: { width: 24, backgroundColor: theme.colors.primary },
  actions: { gap: 5 },
});
