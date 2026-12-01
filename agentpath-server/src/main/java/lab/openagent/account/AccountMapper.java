package lab.openagent.account;

import java.time.LocalDate;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AccountMapper {
    record Account(long id, String username, String displayName, String credentialHash, String role, LocalDate createdOn) {}

    @Select("SELECT id, username, display_name, credential_hash, role, created_on FROM app_user WHERE username = #{username}")
    Account findByUsername(String username);

    @Select("SELECT EXISTS (SELECT 1 FROM app_user)")
    boolean initialized();

    @Insert("""
        INSERT INTO app_user (username, display_name, credential_hash, role, created_on)
        VALUES (#{username}, #{displayName}, #{credentialHash}, 'ADMIN', #{createdOn})
        """)
    void insert(String username, String displayName, String credentialHash, LocalDate createdOn);
}
