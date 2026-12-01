package lab.openagent.config;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.RowMapper;

public final class Rows {
    private Rows() {}

    public static final RowMapper<Map<String, Object>> CAMEL = (result, index) -> {
        Map<String, Object> row = new LinkedHashMap<>();
        var columns = result.getMetaData();
        for (int i = 1; i <= columns.getColumnCount(); i++) {
            row.put(camelCase(columns.getColumnLabel(i)), value(result, i));
        }
        return row;
    };

    private static String camelCase(String name) {
        StringBuilder result = new StringBuilder();
        boolean uppercase = false;
        for (char character : name.toCharArray()) {
            if (character == '_') {
                uppercase = true;
            } else {
                result.append(uppercase ? Character.toUpperCase(character) : character);
                uppercase = false;
            }
        }
        return result.toString();
    }

    private static Object value(ResultSet result, int index) throws SQLException {
        Object value = result.getObject(index);
        return value instanceof Array array ? array.getArray() : value;
    }
}
