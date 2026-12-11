package io.basketiq;

import com.google.gson.Gson;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import weka.associations.*;
import weka.core.Instances;
import weka.core.Version;
import weka.core.converters.ConverterUtils.DataSource;

/** Structured adapter over genuine WEKA models; never generates rules itself. */
public final class WekaRunner {
    private static List<String> names(Collection<? extends Item> items) {
        List<String> result = new ArrayList<>();
        for (Item item : items) {
            if (!"t".equals(item.getItemValueAsString()))
                throw new IllegalStateException("Non-presence item returned by WEKA: " + item);
            result.add(item.getAttribute().name());
        }
        Collections.sort(result);
        return result;
    }
    private static Map<String,Object> itemset(List<String> items, int count, int n) {
        return Map.of("items",items,"count",count,"support",count/(double)n);
    }
    static class InspectableApriori extends Apriori {
        List<Map<String,Object>> itemsets() {
            List<Map<String,Object>> result = new ArrayList<>();
            for (ArrayList<Object> level : m_Ls) for (Object obj : level) {
                ItemSet set = (ItemSet)obj;
                List<String> items = new ArrayList<>();
                for (int i=0; i<m_instances.numAttributes(); i++)
                    if (set.items()[i] >= 0) items.add(m_instances.attribute(i).name());
                Collections.sort(items);
                result.add(itemset(items,set.support(),m_instances.numInstances()));
            }
            return result;
        }
    }
    static class InspectableFPGrowth extends FPGrowth {
        List<Map<String,Object>> itemsets() {
            List<Map<String,Object>> result = new ArrayList<>();
            if (m_largeItemSets != null) for (int i=0; i<m_largeItemSets.size(); i++) {
                FrequentBinaryItemSet set=m_largeItemSets.getItemSet(i);
                result.add(itemset(names(set.getItems()),set.getSupport(),m_largeItemSets.getNumberOfTransactions()));
            }
            return result;
        }
    }
    public static void main(String[] args) throws Exception {
        if (args.length != 8) throw new IllegalArgumentException("algorithm input.arff result.json support confidence candidateLimit delta maxItems");
        String algorithm=args[0];
        Instances data=DataSource.read(args[1]);
        double support=Double.parseDouble(args[3]), confidence=Double.parseDouble(args[4]);
        int candidateLimit=Integer.parseInt(args[5]);
        double delta=Double.parseDouble(args[6]);
        AbstractAssociator model;
        long start=System.nanoTime();
        if (algorithm.equals("apriori")) {
            InspectableApriori a=new InspectableApriori();
            a.setLowerBoundMinSupport(support); a.setUpperBoundMinSupport(1.0);
            a.setDelta(delta); a.setNumRules(candidateLimit); a.setMinMetric(confidence);
            a.setOutputItemSets(true); a.setRemoveAllMissingCols(false);
            model=a;
        } else if (algorithm.equals("fpgrowth")) {
            InspectableFPGrowth f=new InspectableFPGrowth();
            f.setLowerBoundMinSupport(support); f.setUpperBoundMinSupport(1.0);
            f.setMinMetric(confidence); f.setDelta(delta); f.setPositiveIndex(2);
            f.setNumRulesToFind(candidateLimit); f.setFindAllRulesForSupportLevel(true);
            f.setMaxNumberOfItems(Integer.parseInt(args[7])); model=f;
        } else throw new IllegalArgumentException("Unsupported algorithm");
        model.buildAssociations(data);
        double runtime=(System.nanoTime()-start)/1000000.0;
        List<Map<String,Object>> rules=new ArrayList<>();
        for (AssociationRule rule:((AssociationRulesProducer)model).getAssociationRules().getRules()) {
            Map<String,Object> r=new LinkedHashMap<>();
            r.put("antecedent",names(rule.getPremise())); r.put("consequent",names(rule.getConsequence()));
            r.put("union_count",rule.getTotalSupport()); r.put("antecedent_count",rule.getPremiseSupport());
            r.put("consequent_count",rule.getConsequenceSupport()); r.put("total_transactions",rule.getTotalTransactions());
            Map<String,Object> metrics=new LinkedHashMap<>();
            String[] metricNames=rule.getMetricNamesForRule();
            double[] values=rule.getMetricValuesForRule();
            for(int i=0;i<metricNames.length;i++) metrics.put(metricNames[i],Double.isFinite(values[i])?values[i]:null);
            r.put("metrics",metrics); rules.add(r);
        }
        Map<String,Object> output=new LinkedHashMap<>();
        output.put("algorithm",algorithm); output.put("weka_version",Version.VERSION);
        output.put("runtime_ms",runtime); output.put("transaction_count",data.numInstances());
        output.put("item_count",data.numAttributes()); output.put("rules",rules);
        output.put("itemsets",model instanceof InspectableApriori?((InspectableApriori)model).itemsets():((InspectableFPGrowth)model).itemsets());
        output.put("native_options",Arrays.asList(model.getOptions())); output.put("raw_output",model.toString());
        Files.writeString(Path.of(args[2]),new Gson().toJson(output),StandardCharsets.UTF_8);
    }
}
