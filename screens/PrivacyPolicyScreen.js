import React from 'react';
import {ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {AndroidDarkStatusIcons} from '../components/AndroidDarkStatusIcons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {
  PRIVACY_POLICY_SECTIONS,
  PRIVACY_POLICY_TITLE,
  PRIVACY_POLICY_UPDATED,
} from './privacyPolicyContent';
import {hebrewTextAlign} from '../utils/rtlLayout';

/** Privacy policy, opened from Settings. Same look as the terms of use. */
const PrivacyPolicyScreen = ({onClose}) => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, {paddingTop: insets.top}]}>
      <AndroidDarkStatusIcons />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.back}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="חזור">
          <MaterialCommunityIcons name="chevron-left" size={30} color="#000000" />
        </TouchableOpacity>
        <Text style={styles.title}>{PRIVACY_POLICY_TITLE}</Text>
        <View style={styles.back} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, {paddingBottom: insets.bottom + 32}]}>
        <Text style={styles.updated}>{PRIVACY_POLICY_UPDATED}</Text>
        {PRIVACY_POLICY_SECTIONS.map(([heading, paragraphs]) => (
          <View key={heading}>
            <Text style={styles.heading}>{heading}</Text>
            {paragraphs.map(text => (
              <Text key={text} style={styles.body} selectable>
                {text}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#ffffff'},
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    paddingHorizontal: 12,
    minHeight: 52,
  },
  back: {width: 40, height: 40, alignItems: 'center', justifyContent: 'center'},
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
  },
  content: {paddingHorizontal: 20},
  updated: {
    color: '#666666',
    fontSize: 13,
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
  heading: {
    marginTop: 20,
    marginBottom: 4,
    color: '#000000',
    fontSize: 16,
    fontWeight: '700',
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
  body: {
    marginBottom: 8,
    color: '#000000',
    fontSize: 15,
    lineHeight: 24,
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
});

export default PrivacyPolicyScreen;
